-- A charge of the subscription failed and nobody paid it yet (parity ID-053): one line for who manages the firm, on the
-- subscription, until a payment arrives or the subscription ends.
create or replace function private.attention_payment_failed() returns setof ops.attention_due
language sql stable security definer set search_path = ''
as $$
  select s.org_id, 'subscription', s.id::text, null::uuid, null::uuid, null::timestamptz, s.grace_until,
         null::timestamptz, '{}'::jsonb, null::core.firm_function[]
  from billing.subscriptions s
  where s.status = 'past_due'
$$;
