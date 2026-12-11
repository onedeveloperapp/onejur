-- The alerts to the operator past their term (class alertas).
-- Called by worker.retention with the instant its class keeps from. Answers how many rows left.
create or replace function worker.erase_alerts(p_before timestamptz) returns int
language sql volatile security definer set search_path = ''
as $$
  with gone as (
    delete from ops.alerts a where a.last_at < p_before returning 1
  )
  select count(*)::int from gone
$$;
