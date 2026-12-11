-- A checkout started an hour ago or more and still not paid (parity ID-053): one line for who manages the firm, until
-- it is paid or abandoned (by the person, or at checkout_expires_at).
create or replace function private.attention_checkout_pending() returns setof ops.attention_due
language sql stable security definer set search_path = ''
as $$
  select s.org_id, 'subscription', s.id::text, null::uuid, null::uuid, s.created_at + interval '1 hour',
         s.checkout_expires_at, null::timestamptz, '{}'::jsonb, null::core.firm_function[]
  from billing.subscriptions s
  where s.status = 'checkout'
$$;
