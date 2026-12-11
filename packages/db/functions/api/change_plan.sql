-- Who manages the firm moves an active subscription to another plan on sale with a price in the same cycle (parity
-- ID-051), after the provider took the new value for the next charge: kept once, so the same change twice answers the
-- same. What the firm may changes now, with no proration, and a coupon's discount ends with the old plan (both known
-- limits, ID-A03). Another cycle opens a new subscription. Returns changed or unchanged.
create or replace function api.change_plan(p_plan text) returns text
language plpgsql volatile security definer set search_path = ''
as $$
declare
  firm uuid := private.billing_manager();
  s billing.subscriptions;
  plan billing.plans;
  v_value integer;
begin
  select * into s from billing.subscriptions x
  where x.org_id = firm and x.status in ('checkout', 'active', 'past_due')
  for update;
  if s.id is null or s.status = 'checkout' then
    raise exception 'no_subscription' using errcode = '22023';
  end if;
  if s.status = 'past_due' then
    raise exception 'past_due' using errcode = '22023';
  end if;
  if s.cancel_at is not null then
    raise exception 'cancel_scheduled' using errcode = '22023';
  end if;
  if s.plan_key = p_plan then
    return 'unchanged';
  end if;
  select * into plan from billing.plans p where p.key = p_plan and p.on_sale;
  if plan.key is null then
    raise exception 'plan_not_for_sale' using errcode = '22023';
  end if;
  v_value := case s.cycle when 'monthly' then plan.monthly_cents else plan.yearly_cents end;
  if v_value is null or v_value <= 0 then
    raise exception 'cycle_not_offered' using errcode = '22023';
  end if;
  update billing.subscriptions x
  set plan_key = plan.key, value_cents = v_value,
      list_cents = case when x.coupon_code is not null then v_value end,
      coupon_ended_at = case when x.coupon_code is not null then coalesce(x.coupon_ended_at, now()) end,
      updated_at = now()
  where x.id = s.id;
  perform private.record_audit('billing.plan_changed', firm, 'subscription', s.id::text,
    jsonb_build_object('from', s.plan_key, 'to', plan.key, 'value_cents', v_value,
                       'coupon_dropped', s.coupon_code is not null and s.coupon_ended_at is null));
  perform private.billing_settle(firm);
  return 'changed';
end
$$;
