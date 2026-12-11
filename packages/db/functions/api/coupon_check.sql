-- Who manages the firm tries a coupon at the checkout (D6; parity ID-049), before buying: what it takes off, for how
-- many charges, and the price with it of each plan on sale it covers, per cycle. Nothing is kept: the checkout takes it
-- again, held, when it begins. Raises coupon_not_found, coupon_expired, coupon_used_up or coupon_no_plan.
create or replace function api.coupon_check(p_code text) returns jsonb
language plpgsql stable security definer set search_path = ''
as $$
declare
  firm uuid := private.billing_manager();
  c billing.coupons;
  v_plans jsonb;
begin
  c := private.coupon_usable(p_code, false,
         (select s.id from billing.subscriptions s where s.org_id = firm and s.status = 'checkout'));
  select coalesce(jsonb_agg(jsonb_build_object('key', p.key,
                                               'monthly_cents', private.coupon_covers(c, p, 'monthly'),
                                               'yearly_cents', private.coupon_covers(c, p, 'yearly'))
                            order by p.position, p.key), '[]'::jsonb)
  into v_plans
  from billing.plans p
  where p.on_sale
    and (private.coupon_covers(c, p, 'monthly') is not null or private.coupon_covers(c, p, 'yearly') is not null);
  if jsonb_array_length(v_plans) = 0 then
    raise exception 'coupon_no_plan' using errcode = '22023';
  end if;
  return jsonb_build_object('code', c.code, 'percent', c.percent, 'amount_cents', c.amount_cents,
                            'charges', c.charges, 'plans', v_plans);
end
$$;
