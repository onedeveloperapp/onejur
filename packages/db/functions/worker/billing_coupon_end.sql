-- The discount of a coupon ends (billing.coupon_end; D6), after the provider took the plan's price for the next
-- charges: the subscription charges the plan's price again. Returns ended or nothing.
create or replace function worker.billing_coupon_end(p_subscription uuid) returns text
language plpgsql volatile security definer set search_path = ''
as $$
declare
  s billing.subscriptions;
begin
  select * into s from billing.subscriptions x where x.id = p_subscription for update;
  if s.id is null or not coalesce((worker.billing_coupon_due(s.id) ->> 'due')::boolean, false) then
    return 'nothing';
  end if;
  update billing.subscriptions x
  set value_cents = x.list_cents, coupon_ended_at = now(), updated_at = now()
  where x.id = s.id;
  perform private.record_audit('billing.coupon_ended', s.org_id, 'subscription', s.id::text,
    jsonb_build_object('coupon', s.coupon_code, 'value_cents', s.list_cents));
  return 'ended';
end
$$;
