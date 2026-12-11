-- The coupons as the operator writes them (D6; parity ID-056): every coupon, switched on or off, with what it takes
-- off, the plans it names, for how many charges, until when, how many uses it allows and how many it has (a
-- subscription that took it and was not abandoned), newest first.
create or replace function admin.billing_coupons()
returns jsonb
language plpgsql stable security definer set search_path = ''
as $$
begin
  if not private.operator_ok() then
    raise exception 'not_operator' using errcode = '42501';
  end if;
  return coalesce((
    select jsonb_agg(jsonb_build_object(
      'code', c.code, 'percent', c.percent, 'amount_cents', c.amount_cents, 'plans', c.plans,
      'charges', c.charges, 'max_uses', c.max_uses, 'valid_until', c.valid_until, 'active', c.active,
      'note', c.note, 'created_at', c.created_at,
      'uses', (select count(*) from billing.subscriptions s where s.coupon_code = c.code and s.status <> 'abandoned')
    ) order by c.created_at desc, c.code)
    from billing.coupons c), '[]'::jsonb);
end
$$;
