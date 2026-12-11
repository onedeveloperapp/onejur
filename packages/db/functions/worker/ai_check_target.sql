-- The firm a check runs in and who asked for it, while it still waits; null when it ended (another try finished it)
-- or no longer exists.
create or replace function worker.ai_check_target(p_check uuid)
returns jsonb
language sql stable security definer set search_path = ''
as $$
  select jsonb_build_object('org_id', c.org_id, 'requested_by', c.requested_by)
  from ai.checks c
  where c.id = p_check and c.status = 'waiting'
$$;
