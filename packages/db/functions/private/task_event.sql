-- One line of a task's history (parity TR-030; docs/PLANO.md 4.2: ops.entity_events, entity task), ids and codes only.
create or replace function private.task_event(p_task uuid, p_org uuid, p_kind text, p_detail jsonb default '{}'::jsonb)
returns void
language sql volatile security definer set search_path = ''
as $$
  select private.record_event('task', p_task::text, p_org, p_kind, coalesce(p_detail, '{}'::jsonb))
$$;
