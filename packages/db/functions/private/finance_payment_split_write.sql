-- How much of what a payment paid above its bill was fine and how much interest (FI-027), written once known: said by
-- a person (person) or split by the case's fee contract (contract: the rule encargos-v1, run by whoever registers the
-- payment, a person's command or OneJur's reading of the statement), the two always adding up to what came above. The
-- reports take the excess out of the bill's category and say it on the financial line. A payment undone, or one in a
-- closed month, is not split again.
create or replace function private.finance_payment_split_write(
  p_payment uuid,
  p_fine bigint,
  p_interest bigint,
  p_by text
) returns void
language plpgsql volatile security definer set search_path = ''
as $$
declare
  pay fin.bill_payments;
begin
  select * into pay from fin.bill_payments x where x.id = p_payment for update;
  if not found then
    raise exception 'not_found' using errcode = 'P0002';
  end if;
  if pay.undone_at is not null or pay.extra_cents <= 0 then
    raise exception 'nothing_above' using errcode = '22023';
  end if;
  if coalesce(p_by, '') not in ('person', 'contract') or p_fine is null or p_interest is null or p_fine < 0
     or p_interest < 0 or p_fine + p_interest <> pay.extra_cents then
    raise exception 'split' using errcode = '22023';
  end if;
  if private.finance_month_closed(pay.org_id, pay.paid_on) then
    raise exception 'month_closed' using errcode = '22023';
  end if;
  update fin.bill_payments
  set fine_cents = p_fine, interest_cents = p_interest, split_by = p_by, split_at = now()
  where id = pay.id;
end
$$;
