-- Who enters in the books says, after the payment, how much of what came above a bill was fine and how much interest
-- ("Separar multa e juros", FI-027), the two adding up to it; never in a closed month. On the record.
create or replace function api.fin_payment_split(p_payment uuid, p_fine bigint, p_interest bigint) returns void
language plpgsql volatile security definer set search_path = ''
as $$
declare
  firm uuid := private.finance_guard('operate');
  pay fin.bill_payments;
begin
  select * into pay from fin.bill_payments x where x.id = p_payment and x.org_id = firm;
  if not found then
    raise exception 'not_found' using errcode = 'P0002';
  end if;
  perform private.finance_payment_split_write(pay.id, p_fine, p_interest, 'person');
  perform private.record_audit('fin.payment_split', firm, 'fin_bill', pay.bill_id::text,
    jsonb_build_object('fine', p_fine, 'interest', p_interest));
end
$$;
