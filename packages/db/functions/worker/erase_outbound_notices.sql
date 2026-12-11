-- The record of each notice sent, skipped or given up past its term (class envios); one still waiting stays.
-- Called by worker.retention with the instant its class keeps from. Answers how many rows left.
create or replace function worker.erase_outbound_notices(p_before timestamptz) returns int
language sql volatile security definer set search_path = ''
as $$
  with gone as (
    delete from ops.outbound_notices n
    where n.reserved_at < p_before and n.state in ('sent', 'skipped', 'failed', 'unconfirmed') returning 1
  )
  select count(*)::int from gone
$$;
