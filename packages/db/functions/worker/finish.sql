-- A job done: its row leaves the queue and its run is recorded, and so does a dead row of the same kind and subject:
-- what it failed to do is done. False when the lease was lost (another reservation took it after it expired). A
-- waiting row of the same subject, due now, wakes the worker again.
create or replace function worker.finish(p_id bigint, p_worker text) returns boolean
language plpgsql volatile security definer set search_path = ''
as $$
declare
  j ops.jobs;
begin
  delete from ops.jobs where id = p_id and state = 'running' and locked_by = p_worker returning * into j;
  if j.id is null then
    return false;
  end if;
  delete from ops.jobs d where d.kind = j.kind and d.key = j.key and d.state = 'dead';
  insert into ops.job_runs (job_id, kind, lane, org_id, key, attempt, outcome, worker, started_at)
  values (j.id, j.kind, j.lane, j.org_id, j.key, j.attempts, 'done', p_worker, j.updated_at);
  if exists (select 1 from ops.jobs q where q.kind = j.kind and q.key = j.key and q.state = 'queued' and q.run_at <= now()) then
    perform pg_notify('jobs', j.lane);
  end if;
  return true;
end
$$;
