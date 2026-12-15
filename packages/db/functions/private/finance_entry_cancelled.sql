-- What an entry's cancellation undoes besides the entry (FI-009), in the command's transaction, before the accounts
-- are written again: every payment of a bill the entry made is undone (the bill reopens for what is still owed, its
-- receipt is voided), and what the entry was of the clients' money is undone (FI-062).
create or replace function private.finance_entry_cancelled(p_entry uuid) returns void
language plpgsql volatile security definer set search_path = ''
as $$
declare
  pay uuid;
begin
  for pay in select p.id from fin.bill_payments p where p.entry_id = p_entry and p.undone_at is null loop
    perform private.finance_payment_undo(pay);
  end loop;
  perform private.finance_money_entry_cancelled(p_entry);
end
$$;
