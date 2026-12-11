-- The record of the retention itself past its term (class retencao).
-- Called by worker.retention with the instant its class keeps from. Answers how many rows left.
create or replace function worker.erase_retention_runs(p_before timestamptz) returns int
language sql volatile security definer set search_path = ''
as $$
  with gone as (
    delete from ops.retention_runs r where r.at < p_before returning 1
  )
  select count(*)::int from gone
$$;
