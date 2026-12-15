-- A person of the firm writes a task (parity TR-030, TR-039, TR-A08): a new one, or a change of its title, notes, owner,
-- day or column. A new one says where it came from (a case, a conversation, or the firm itself) and may bring its
-- checklist; it is of whom the person chose, of the person by default, or of nobody when they said so. OneJur's own
-- task changes only its notes. The limits are TASK_LIMITS' (the form and the command say them too: title 2 to 160,
-- notes up to 4.000, 30 items of up to 200); a text over them is refused, never cut. On the task's history and the
-- trail with ids only. Returns the task.
create or replace function api.task_save(p_task uuid, p_fields jsonb) returns uuid
language plpgsql volatile security definer set search_path = ''
as $$
declare
  firm uuid := private.task_actor();
  f jsonb := coalesce(p_fields, '{}'::jsonb);
  t work.tasks;
  v_title text := nullif(btrim(regexp_replace(coalesce(f ->> 'title', ''), '\s+', ' ', 'g')), '');
  v_notes text := nullif(btrim(coalesce(f ->> 'notes', '')), '');
  v_owner uuid;
  v_due date;
  v_column uuid;
  v_origin text := coalesce(nullif(f ->> 'origin', ''), 'internal');
  v_case uuid;
  v_conversation uuid;
  v_id uuid;
  v_item jsonb;
  v_position int := 0;
begin
  if p_task is not null then
    select * into t from work.tasks x where x.id = p_task and x.org_id = firm for update;
    if not found then
      raise exception 'task_not_found' using errcode = 'P0002';
    end if;
    if t.by_one and exists (select 1 from jsonb_object_keys(f) k where k <> 'notes') then
      raise exception 'one_moves' using errcode = '42501';
    end if;
  end if;
  if (t.id is null or f ? 'title')
     and (v_title is null or char_length(v_title) not between 2 and 160 or v_title ~ '[[:cntrl:]]') then
    raise exception 'title' using errcode = '22023';
  end if;
  if v_notes is not null and char_length(v_notes) > 4000 then
    raise exception 'notes' using errcode = '22023';
  end if;
  if f ? 'owner_id' and nullif(f ->> 'owner_id', '') is not null then
    if (f ->> 'owner_id') !~ '^[0-9a-f-]{36}$' then
      raise exception 'owner' using errcode = '22023';
    end if;
    v_owner := (f ->> 'owner_id')::uuid;
    if not exists (select 1 from core.memberships m where m.org_id = firm and m.user_id = v_owner) then
      raise exception 'owner' using errcode = '22023';
    end if;
  end if;
  if f ? 'due_on' and nullif(f ->> 'due_on', '') is not null then
    if (f ->> 'due_on') !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$' then
      raise exception 'due_on' using errcode = '22023';
    end if;
    v_due := (f ->> 'due_on')::date;
    if v_due not between date '2019-01-01' and date '2100-12-31' then
      raise exception 'due_on' using errcode = '22023';
    end if;
  end if;
  if nullif(f ->> 'column_id', '') is not null then
    select c.id into v_column from work.task_columns c where c.id::text = f ->> 'column_id' and c.org_id = firm;
    if v_column is null then
      raise exception 'column' using errcode = '22023';
    end if;
  end if;

  if t.id is null then
    if v_origin not in ('case', 'conversation', 'internal') then
      raise exception 'origin' using errcode = '22023';
    end if;
    if v_origin = 'case' then
      select c.id into v_case from cases.cases c where c.id::text = f ->> 'case_id' and c.org_id = firm;
      if v_case is null then
        raise exception 'case_not_found' using errcode = 'P0002';
      end if;
    elsif v_origin = 'conversation' then
      select v.id into v_conversation from msg.conversations v
      where v.id::text = f ->> 'conversation_id' and v.org_id = firm;
      if v_conversation is null then
        raise exception 'conversation_not_found' using errcode = 'P0002';
      end if;
    end if;
    if f ? 'checklist' and (jsonb_typeof(f -> 'checklist') <> 'array' or jsonb_array_length(f -> 'checklist') > 30
       or exists (select 1 from jsonb_array_elements(f -> 'checklist') x
                  where jsonb_typeof(x) <> 'string' or char_length(btrim(x #>> '{}')) not between 1 and 200
                     or (x #>> '{}') ~ '[[:cntrl:]]')) then
      raise exception 'checklist' using errcode = '22023';
    end if;
    insert into work.tasks (org_id, title, notes, column_id, position, owner_id, due_on, origin, case_id,
                            conversation_id, created_by)
    values (firm, v_title, v_notes, coalesce(v_column, private.task_column_of(firm, 'todo')),
            coalesce((select max(x.position) from work.tasks x where x.org_id = firm), 0) + 1,
            case when f ? 'owner_id' then v_owner else auth.uid() end, v_due, v_origin, v_case, v_conversation,
            auth.uid())
    returning id into v_id;
    for v_item in select value from jsonb_array_elements(coalesce(f -> 'checklist', '[]'::jsonb)) loop
      v_position := v_position + 1;
      insert into work.task_checklist_items (org_id, task_id, position, text)
      values (firm, v_id, v_position, btrim(v_item #>> '{}'));
    end loop;
    perform private.task_event(v_id, firm, 'task.created', jsonb_build_object('origin', v_origin));
    if v_case is not null then
      perform private.record_event('case', v_case::text, firm, 'case.task_created', jsonb_build_object('task', v_id));
    end if;
    if v_column is not null and exists (select 1 from work.task_columns c where c.id = v_column and c.stage = 'done') then
      update work.tasks set done_at = now(), done_by = auth.uid() where id = v_id;
    end if;
    perform private.task_attention(v_id);
    perform private.record_audit('work.task_created', firm, 'task', v_id::text, jsonb_build_object('origin', v_origin));
    return v_id;
  end if;

  update work.tasks set
    title = case when f ? 'title' then v_title else title end,
    notes = case when f ? 'notes' then v_notes else notes end,
    owner_id = case when f ? 'owner_id' then v_owner else owner_id end,
    due_on = case when f ? 'due_on' then v_due else due_on end,
    updated_at = now()
  where id = t.id;
  if f ? 'owner_id' and v_owner is distinct from t.owner_id then
    perform private.task_event(t.id, firm, 'task.owner', jsonb_build_object('from', t.owner_id, 'to', v_owner));
  end if;
  if f ? 'due_on' and v_due is distinct from t.due_on then
    perform private.task_event(t.id, firm, 'task.due', jsonb_build_object('from', t.due_on, 'to', v_due));
  end if;
  if (f ? 'title' and v_title is distinct from t.title) or (f ? 'notes' and v_notes is distinct from t.notes) then
    perform private.task_event(t.id, firm, 'task.edited', '{}'::jsonb);
  end if;
  if v_column is not null and v_column is distinct from t.column_id then
    perform api.task_move(t.id, v_column, null);
  end if;
  perform private.task_attention(t.id);
  perform private.record_audit('work.task_changed', firm, 'task', t.id::text,
    jsonb_build_object('fields', (select jsonb_agg(k order by k) from jsonb_object_keys(f) k)));
  return t.id;
end
$$;
