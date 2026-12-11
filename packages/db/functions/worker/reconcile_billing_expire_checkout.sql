-- The checkouts past their end with no job (ops.reconcile, at every tick).
create or replace function worker.reconcile_billing_expire_checkout() returns int
language sql volatile security definer set search_path = ''
as $$
  select count(private.enqueue('billing.expire_checkout', x.id::text, x.org_id, '{}'::jsonb, x.checkout_expires_at))::int
  from billing.subscriptions x
  where x.status = 'checkout' and x.checkout_expires_at <= now()
    and not exists (select 1 from ops.jobs j where j.kind = 'billing.expire_checkout' and j.key = x.id::text)
$$;
