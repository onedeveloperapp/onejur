-- What came of a check: done with its run, or failed with the run's code (or the refusal's, with no run). Only a check
-- that still waits changes. Returns whether it changed.
create or replace function worker.ai_check_done(p_check uuid, p_run uuid, p_ok boolean, p_code text)
returns boolean
language plpgsql volatile security definer set search_path = ''
as $$
begin
  update ai.checks c
  set status = case when p_ok then 'done' else 'failed' end,
      run_id = p_run,
      code = case when p_ok then null else coalesce(nullif(p_code, ''), 'failed') end,
      finished_at = now()
  where c.id = p_check and c.status = 'waiting';
  return found;
end
$$;
