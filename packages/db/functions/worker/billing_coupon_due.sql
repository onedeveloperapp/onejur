-- Whether a subscription's coupon has given all its discounted charges (billing.coupon_end; D6): what the worker asks
-- the provider before it ends the discount here, the price of the plan from the next charge on.
create or replace function worker.billing_coupon_due(p_subscription uuid) returns jsonb
language sql stable security definer set search_path = ''
as $$
  select jsonb_build_object(
    'due', s.coupon_code is not null and s.coupon_ended_at is null and s.coupon_charges is not null
           and s.status in ('active', 'past_due')
           and (select count(*) from billing.invoices i where i.subscription_id = s.id and i.status = 'paid')
               >= s.coupon_charges,
    'provider', s.provider, 'provider_subscription_id', s.provider_subscription_id,
    'list_cents', s.list_cents, 'cycle', s.cycle,
    'plan_name', (select p.name from billing.plans p where p.key = s.plan_key))
  from billing.subscriptions s where s.id = p_subscription
$$;
