-- The open tasks of nobody (parity TR-038): each waits for who decides for the firm until somebody takes it. OneJur's
-- own work is nobody's on purpose and never waits. The same values private.task_attention opens the line with.
create or replace function private.attention_task_unowned() returns setof ops.attention_due
language sql stable security definer set search_path = ''
as $$
  select t.org_id, 'task', t.id::text, t.case_id, null::uuid, t.created_at,
         case when t.due_on is not null then private.brasilia_start(t.due_on) end,
         case when t.due_on is not null then private.brasilia_start(t.due_on + 1) end, '{}'::jsonb,
         null::core.firm_function[]
  from work.tasks t
  where t.done_at is null and not t.by_one and t.owner_id is null
$$;
