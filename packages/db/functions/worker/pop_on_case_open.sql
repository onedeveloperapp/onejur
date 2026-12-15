-- What OneJur does with a case just opened (parity TR-035, TR-036; docs/PLANO.md 4.5, line 74, work.pop_on_case_open):
-- the firm's POP of a case opened, written before the case opened, is put in motion once per case (its days counted by
-- work.pop_apply), and the firm's work an area's script names for the case's kind becomes the board's tasks of who
-- cares for the case, once per step (what the script says the client does stays on the area's card). Never for a case
-- brought from another system, closed or refused. Returns how many runs and tasks it made.
create or replace function worker.pop_on_case_open(p_case uuid) returns int
language plpgsql volatile security definer set search_path = ''
as $$
declare
  c cases.cases;
  v_runs int := 0;
  v_tasks int := 0;
  v_owner uuid;
  v_todo uuid;
  v_base double precision;
  v_task uuid;
  w record;
begin
  select * into c from cases.cases x where x.id = p_case for update;
  if not found or c.origin = 'import' or c.stage in ('closed', 'refused') then
    return 0;
  end if;
  if exists (select 1 from work.pops p where p.org_id = c.org_id and p.trigger = 'case_opened'
             and p.archived_at is null and p.created_at <= c.opened_at) then
    v_runs := private.pop_apply_on(c.org_id, 'case_opened', 'case', c.id::text,
                                   (c.opened_at at time zone 'America/Sao_Paulo')::date, c.id, null);
  end if;
  if c.area_script_id is not null then
    perform private.task_columns_seed(c.org_id);
    v_todo := private.task_column_of(c.org_id, 'todo');
    v_base := coalesce((select max(t.position) from work.tasks t where t.org_id = c.org_id), 0);
    select x.user_id into v_owner from core.memberships x where x.org_id = c.org_id and x.user_id = c.responsible_id;
    for w in
      select s.value, s.ordinality
      from core.area_scripts a
      cross join lateral jsonb_array_elements(coalesce(a.script -> 'tarefas', '[]'::jsonb)) with ordinality as s (value, ordinality)
      where a.id = c.area_script_id and s.value ->> 'quem' = 'escritorio'
        and char_length(btrim(coalesce(s.value ->> 'nome', ''))) >= 2
        and coalesce(s.value ->> 'chave', '') ~ '^[a-z0-9_]{2,40}$'
        and (jsonb_array_length(coalesce(s.value -> 'tipos', '[]'::jsonb)) = 0 or (s.value -> 'tipos') ? c.case_type)
    loop
      v_task := null;
      insert into work.tasks (org_id, title, column_id, position, owner_id, origin, case_id, script_key)
      values (c.org_id, left(btrim(regexp_replace(w.value ->> 'nome', '\s+', ' ', 'g')), 160), v_todo,
              v_base + w.ordinality, v_owner, 'case', c.id, w.value ->> 'chave')
      on conflict (case_id, script_key) where script_key is not null do nothing
      returning id into v_task;
      if v_task is not null then
        perform private.task_event(v_task, c.org_id, 'task.created',
          jsonb_build_object('origin', 'script', 'script', c.area_script_id));
        perform private.task_attention(v_task);
        v_tasks := v_tasks + 1;
      end if;
    end loop;
    if v_tasks > 0 then
      perform private.record_event('case', c.id::text, c.org_id, 'case.script_tasks', jsonb_build_object('tasks', v_tasks));
      perform private.record_audit('work.script_tasks_made', c.org_id, 'case', c.id::text,
        jsonb_build_object('tasks', v_tasks));
      perform private.record_work('work.script_tasks', c.org_id, c.id, 'case', c.id::text);
    end if;
  end if;
  return v_runs + v_tasks;
end
$$;
