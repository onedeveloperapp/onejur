-- The coupons whose discounted charges were all paid with no job (ops.reconcile, at every tick).
create or replace function worker.reconcile_billing_coupon_end() returns int
language sql volatile security definer set search_path = ''
as $$
  select count(private.enqueue('billing.coupon_end', x.id::text, x.org_id, '{}'::jsonb, now()))::int
  from billing.subscriptions x
  where x.coupon_code is not null and x.coupon_ended_at is null and x.coupon_charges is not null
    and x.status in ('active', 'past_due')
    and (select count(*) from billing.invoices i where i.subscription_id = x.id and i.status = 'paid') >= x.coupon_charges
    and not exists (select 1 from ops.jobs j where j.kind = 'billing.coupon_end' and j.key = x.id::text)
$$;
