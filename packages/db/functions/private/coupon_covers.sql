-- The price of a plan's cycle with a coupon, or null when the coupon does not cover it: a plan it does not name, a cycle
-- the plan does not sell, or a price that would fall under billing_min_charge_cents.
create or replace function private.coupon_covers(c billing.coupons, p billing.plans, p_cycle text) returns integer
language plpgsql stable security definer set search_path = ''
as $$
declare
  v_list integer := case p_cycle when 'monthly' then p.monthly_cents when 'yearly' then p.yearly_cents end;
  v_price integer;
begin
  if v_list is null or v_list <= 0 or (c.plans is not null and not p.key = any (c.plans)) then
    return null;
  end if;
  v_price := private.coupon_price(c.percent, c.amount_cents, v_list);
  if v_price < coalesce((private.knobs() ->> 'billing_min_charge_cents')::int, 500) then
    return null;
  end if;
  return v_price;
end
$$;
