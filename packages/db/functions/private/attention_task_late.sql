-- The open tasks of a person with a day (parity TR-038): each waits for its person from the day after it. The same
-- values private.task_attention opens the line with.
create or replace function private.attention_task_late() returns setof ops.attention_due
language sql stable security definer set search_path = ''
as $$
  select t.org_id, 'task', t.id::text, t.case_id, t.owner_id, private.brasilia_start(t.due_on + 1),
         private.brasilia_start(t.due_on), private.brasilia_start(t.due_on + 1), '{}'::jsonb, null::core.firm_function[]
  from work.tasks t
  where t.done_at is null and not t.by_one and t.owner_id is not null and t.due_on is not null
$$;
