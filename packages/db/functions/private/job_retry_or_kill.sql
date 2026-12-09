-- After a failure or an expired lease: try again later with the kind's backoff, or, past its attempts, keep the job as
-- dead (a row the operator sees, counted in ops.alerts so the tick tells the operator). When an enqueue of the same
-- subject arrived while it ran, that waiting row is the next execution and this one ends merged. Records the run.
-- Used only by the worker's definer functions.
create or replace function private.job_retry_or_kill(p_job ops.jobs, p_code text, p_retry boolean, p_outcome text)
returns text
language plpgsql volatile security definer set search_path = ''
as $$
declare
  k ops.job_kinds;
  v_waiting bigint;
  v_result text;
begin
  select * into k from ops.job_kinds where kind = p_job.kind;
  select q.id into v_waiting from ops.jobs q where q.kind = p_job.kind and q.key = p_job.key and q.state = 'queued';
  if p_retry and p_job.attempts < k.max_attempts and v_waiting is not null then
    delete from ops.jobs where id = p_job.id;
    v_result := 'merged';
  elsif p_retry and p_job.attempts < k.max_attempts then
    update ops.jobs
    set state = 'queued',
        run_at = now() + make_interval(secs => k.backoff_seconds[least(greatest(p_job.attempts, 1), cardinality(k.backoff_seconds))]),
        locked_until = null, locked_by = null, last_error_code = p_code, updated_at = now()
    where id = p_job.id;
    v_result := p_outcome;
  else
    update ops.jobs
    set state = 'dead', locked_until = null, locked_by = null, last_error_code = p_code, updated_at = now()
    where id = p_job.id;
    v_result := 'dead';
    perform private.alert_count('job_dead', p_job.kind, p_code);
  end if;
  insert into ops.job_runs (job_id, kind, lane, org_id, key, attempt, outcome, error_code, worker, started_at)
  values (p_job.id, p_job.kind, p_job.lane, p_job.org_id, p_job.key, p_job.attempts, v_result, p_code, p_job.locked_by, p_job.updated_at);
  return v_result;
end
$$;
