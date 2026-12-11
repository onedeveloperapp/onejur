-- The price of a charge with a coupon (D6): a percent off, rounded to the cent, or an amount off; never under zero.
create or replace function private.coupon_price(p_percent integer, p_amount integer, p_cents integer) returns integer
language sql immutable set search_path = ''
as $$
  select greatest(case when p_percent is not null then round(p_cents * (100 - p_percent) / 100.0)::integer
                       else p_cents - coalesce(p_amount, 0) end, 0)
$$;
