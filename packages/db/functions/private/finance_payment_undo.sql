-- Undoes a bill's payment (FI-009, FI-026): its entry was cancelled, or a person or OneJur undid the line that paid it.
-- The payment is kept, marked undone; the bill is written again (it reopens for what is still owed) and what the
-- payment owed is undone in the same transaction (private.finance_payment_unmade: the receipt voided and its document
-- revoked, a colleague's share not paid yet cancelled).
create or replace function private.finance_payment_undo(p_payment uuid) returns void
language plpgsql volatile security definer set search_path = ''
as $$
declare
  pay fin.bill_payments;
begin
  update fin.bill_payments set undone_at = now() where id = p_payment and undone_at is null
  returning * into pay;
  if not found then
    return;
  end if;
  perform private.finance_bill_recompute(pay.bill_id);
  perform private.finance_payment_unmade(pay.id);
end
$$;
