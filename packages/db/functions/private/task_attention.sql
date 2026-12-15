-- What a task asks of a person, kept in ops.attention when it changes (parity TR-038): an open task of a person with a
-- day waits for that person, shown from the day after it (the group "Atrasado"; the day's own tasks are the Hoje's card);
-- an open task of nobody, not OneJur's, waits for who decides for the firm. A task done, deleted or OneJur's closes both.
-- The values are those the hourly check's predicates answer, so it finds nothing to correct.
create or replace function private.task_attention(p_task uuid) returns void
language plpgsql volatile security definer set search_path = ''
as $$
declare
  t work.tasks;
  v_org uuid;
begin
  select * into t from work.tasks x where x.id = p_task;
  if not found then
    select a.org_id into v_org from ops.attention a
    where a.subject_type = 'task' and a.subject_id = p_task::text limit 1;
    if v_org is not null then
      perform private.attention_close('work.task_late', v_org, 'task', p_task::text);
      perform private.attention_close('work.task_unowned', v_org, 'task', p_task::text);
    end if;
    return;
  end if;
  if t.done_at is null and not t.by_one and t.owner_id is not null and t.due_on is not null then
    perform private.attention_open('work.task_late', t.org_id, 'task', t.id::text, t.case_id, t.owner_id,
      private.brasilia_start(t.due_on), private.brasilia_start(t.due_on + 1), private.brasilia_start(t.due_on + 1),
      '{}'::jsonb);
  else
    perform private.attention_close('work.task_late', t.org_id, 'task', t.id::text);
  end if;
  if t.done_at is null and not t.by_one and t.owner_id is null then
    perform private.attention_open('work.task_unowned', t.org_id, 'task', t.id::text, t.case_id, null,
      case when t.due_on is not null then private.brasilia_start(t.due_on) end,
      case when t.due_on is not null then private.brasilia_start(t.due_on + 1) end, t.created_at, '{}'::jsonb);
  else
    perform private.attention_close('work.task_unowned', t.org_id, 'task', t.id::text);
  end if;
end
$$;
