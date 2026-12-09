-- A job that failed: tried again with the kind's backoff (p_retry), or kept as dead. Answers retry, merged, dead, or
-- lease_lost when this worker no longer holds it.
create or replace function worker.fail(p_id bigint, p_worker text, p_error_code text, p_retry boolean default true)
returns text
language plpgsql volatile security definer set search_path = ''
as $$
declare
  j ops.jobs;
begin
  select * into j from ops.jobs where id = p_id and state = 'running' and locked_by = p_worker for update;
  if j.id is null then
    return 'lease_lost';
  end if;
  return private.job_retry_or_kill(j, p_error_code, p_retry, 'retry');
end
$$;
