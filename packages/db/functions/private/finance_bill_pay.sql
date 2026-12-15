-- The one writer of a bill's payment (FI-025, FI-026): by a person (the bills' command) or by OneJur (a line of the
-- statement the conciliation read as the bill's, p_by_one). The entry is already written: this ties it to the bill with
-- how much of the bill's base it paid, what came above (fine and interest, split apart later or by the contract) and
-- what was let go as a discount; then the bill is written again and what the payment owes is done in the same
-- transaction (private.finance_payment_made: the client's receipt, a colleague's share of the fees). Answers the
-- payment.
create or replace function private.finance_bill_pay(
  p_bill uuid,
  p_entry uuid,
  p_paid_on date,
  p_base bigint,
  p_extra bigint default 0,
  p_discount bigint default 0,
  p_by_one boolean default false
) returns uuid
language plpgsql volatile security definer set search_path = ''
as $$
declare
  b fin.bills;
  saved uuid;
begin
  select * into b from fin.bills where id = p_bill for update;
  if not found then
    raise exception 'not_found' using errcode = 'P0002';
  end if;
  if b.status <> 'open' then
    raise exception 'bill_not_open' using errcode = '22023';
  end if;
  if p_base is null or p_base <= 0 or coalesce(p_extra, 0) < 0 or coalesce(p_discount, 0) < 0
     or p_base + coalesce(p_discount, 0) > b.cents - b.paid_cents then
    raise exception 'cents' using errcode = '22023';
  end if;
  insert into fin.bill_payments (org_id, bill_id, entry_id, paid_on, base_cents, extra_cents, discount_cents, by_one,
                                 created_by)
  values (b.org_id, b.id, p_entry, p_paid_on, p_base, coalesce(p_extra, 0), coalesce(p_discount, 0),
          coalesce(p_by_one, false), case when coalesce(p_by_one, false) then null else auth.uid() end)
  returning id into saved;
  perform private.finance_bill_recompute(b.id);
  perform private.finance_payment_made(saved);
  return saved;
end
$$;
