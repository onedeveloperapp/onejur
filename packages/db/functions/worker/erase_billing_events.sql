-- The provider's events applied before the term (class eventos_de_cobranca); one still waiting stays.
-- Called by worker.retention with the instant its class keeps from. Answers how many rows left.
create or replace function worker.erase_billing_events(p_before timestamptz) returns int
language sql volatile security definer set search_path = ''
as $$
  with gone as (
    delete from billing.webhook_inbox e where e.done_at < p_before returning 1
  )
  select count(*)::int from gone
$$;
