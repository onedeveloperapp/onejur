-- The tasks of a POP's run (parity TR-032, TR-035), one per step in order, each dated by the day the backend counted by
-- the rule tarefa-v1 (p_days, one 'YYYY-MM-DD' or null per step), of whom the step says (private.pop_step_owner), in the
-- board's first column, with its checklist, the step it waits for, the deadline it serves and the run's rule. OneJur's
-- own work follows its state at once, and a step that tells the client wakes the case's notices for its day. Returns how
-- many it made.
create or replace function private.pop_make_tasks(p_run uuid, p_days jsonb, p_applier uuid) returns int
language plpgsql volatile security definer set search_path = ''
as $$
declare
  r work.pop_runs;
  p work.pops;
  v_step jsonb;
  v_index int := 0;
  v_owner jsonb;
  v_made uuid[] := '{}';
  v_task uuid;
  v_todo uuid;
  v_base double precision;
  v_day text;
begin
  select * into r from work.pop_runs x where x.id = p_run;
  select * into p from work.pops x where x.id = r.pop_id;
  if r.id is null or p.id is null then
    return 0;
  end if;
  v_todo := private.task_column_of(r.org_id, 'todo');
  v_base := coalesce((select max(t.position) from work.tasks t where t.org_id = r.org_id), 0);
  for v_step in select value from jsonb_array_elements(p.steps) loop
    v_index := v_index + 1;
    v_owner := private.pop_step_owner(r.org_id, v_step, r.case_id, r.deadline_id, p_applier);
    v_day := p_days ->> (v_index - 1);
    insert into work.tasks (org_id, title, column_id, position, owner_id, by_one, own_work, own_message, due_on, origin,
                            case_id, pop_run_id, step_position, offset_code, rule_version, deadline_id, waits_for,
                            created_by)
    values (r.org_id, left(btrim(regexp_replace(v_step ->> 'title', '\s+', ' ', 'g')), 160), v_todo, v_base + v_index,
            (v_owner ->> 'owner')::uuid, (v_owner ->> 'by_one')::boolean, v_owner ->> 'one_work',
            v_owner ->> 'message',
            case when v_day ~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$' then v_day::date end,
            case when r.case_id is null then 'internal' else 'case' end, r.case_id, r.id, v_index,
            v_step ->> 'offset', r.rule_version, r.deadline_id,
            case when (v_step ->> 'after') ~ '^[0-9]{1,2}$' then v_made[(v_step ->> 'after')::int] end,
            p_applier)
    returning id into v_task;
    v_made := v_made || v_task;
    insert into work.task_checklist_items (org_id, task_id, position, text)
    select r.org_id, v_task, c.ordinality, left(btrim(c.value #>> '{}'), 200)
    from jsonb_array_elements(coalesce(v_step -> 'checklist', '[]'::jsonb)) with ordinality as c (value, ordinality)
    where jsonb_typeof(c.value) = 'string' and char_length(btrim(c.value #>> '{}')) between 1 and 200
      and c.ordinality <= 30;
    perform private.task_event(v_task, r.org_id, 'task.created',
      jsonb_build_object('origin', 'pop', 'pop', p.id, 'run', r.id, 'step', v_index));
    if (v_owner ->> 'by_one')::boolean then
      perform private.task_follow(v_task);
      -- The client is told on the step's day, by the process notices of F4 (msg.client_notice, keyed by the case).
      if v_owner ->> 'one_work' = 'notify_client' then
        perform private.enqueue('msg.client_notice', r.case_id::text, r.org_id, '{}'::jsonb,
          greatest(now(), coalesce(case when v_day ~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$'
                                          then private.brasilia_start(v_day::date) + interval '9 hours' end, now())));
      end if;
    else
      perform private.task_attention(v_task);
    end if;
  end loop;
  update work.pop_runs set tasks = v_index where id = r.id;
  return v_index;
end
$$;
