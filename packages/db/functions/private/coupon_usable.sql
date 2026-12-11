-- A coupon a firm may take now (D6; parity ID-049), by its code as typed (spaces and case set aside): switched on, not
-- past its day and with a use left. A use is a subscription that took it and was not abandoned; p_except leaves out the
-- firm's own checkout, which may be taking it again. With p_lock the coupon is held until the transaction ends, so two
-- checkouts never take its last use. Raises coupon_not_found, coupon_expired or coupon_used_up.
create or replace function private.coupon_usable(p_code text, p_lock boolean, p_except uuid default null)
returns billing.coupons
language plpgsql volatile security definer set search_path = ''
as $$
declare
  c billing.coupons;
  v_code text := upper(btrim(coalesce(p_code, '')));
begin
  if p_lock then
    select * into c from billing.coupons x where x.code = v_code for update;
  else
    select * into c from billing.coupons x where x.code = v_code;
  end if;
  if c.code is null or not c.active then
    raise exception 'coupon_not_found' using errcode = '22023';
  end if;
  if c.valid_until is not null and c.valid_until <= now() then
    raise exception 'coupon_expired' using errcode = '22023';
  end if;
  if c.max_uses is not null and (
       select count(*) from billing.subscriptions s
       where s.coupon_code = c.code and s.status <> 'abandoned' and s.id is distinct from p_except) >= c.max_uses then
    raise exception 'coupon_used_up' using errcode = '22023';
  end if;
  return c;
end
$$;
