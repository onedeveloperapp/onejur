-- The firm a check runs in, while it still waits; null when it ended (another try finished it) or no longer exists. The
-- run is the platform's, so who asked for it (an operator, of no firm) stays on the row and never goes to the run.
create or replace function worker.ai_check_target(p_check uuid)
returns jsonb
language sql stable security definer set search_path = ''
as $$
  select jsonb_build_object('org_id', c.org_id)
  from ai.checks c
  where c.id = p_check and c.status = 'waiting'
$$;
