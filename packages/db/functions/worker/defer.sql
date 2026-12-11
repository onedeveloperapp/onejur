-- A job put back to wait for something outside it (the provider down, the month's quota of AI): queued again for
-- p_until, its attempt given back, so a pause the firm did not cause never spends the firm's tries (docs/PLANO.md
-- 4.7; parity IA-008). A waiting row of the same subject takes its place, as a retry would. Answers deferred, merged,
-- or lease_lost when this worker no longer holds it.
create or replace function worker.defer(p_id bigint, p_worker text, p_until timestamptz, p_code text) returns text
language plpgsql volatile security definer set search_path = ''
as $$
declare
  j ops.jobs;
  v_waiting bigint;
  v_result text := 'deferred';
begin
  select * into j from ops.jobs where id = p_id and state = 'running' and locked_by = p_worker for update;
  if j.id is null then
    return 'lease_lost';
  end if;
  select q.id into v_waiting from ops.jobs q where q.kind = j.kind and q.key = j.key and q.state = 'queued';
  if v_waiting is not null then
    delete from ops.jobs where id = j.id;
    update ops.jobs set run_at = greatest(run_at, p_until), updated_at = now() where id = v_waiting;
    v_result := 'merged';
  else
    update ops.jobs
    set state = 'queued', run_at = greatest(p_until, now()), attempts = greatest(j.attempts - 1, 0),
        locked_until = null, locked_by = null, last_error_code = left(p_code, 64), updated_at = now()
    where id = j.id;
  end if;
  insert into ops.job_runs (job_id, kind, lane, org_id, key, attempt, outcome, error_code, worker, started_at)
  values (j.id, j.kind, j.lane, j.org_id, j.key, j.attempts, v_result, left(p_code, 64), p_worker, j.updated_at);
  return v_result;
end
$$;
