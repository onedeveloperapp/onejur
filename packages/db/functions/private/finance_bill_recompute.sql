-- What a bill keeps of its payments (FI-025, FI-026): how much of its base was paid (every payment not undone), the
-- day of its last payment, and its status, open or paid (a bill cancelled, renegotiated or written off stays as it
-- is). A bill no longer open is reminded no more (remind_next_at cleared; FI-035: the payment read in the statement
-- closes the account and the reminders). Then what waits of the bill (private.finance_bill_attention) and the client's
-- state (private.finance_person_overdue) are written again. Run by every command that pays or undoes a payment.
create or replace function private.finance_bill_recompute(p_bill uuid) returns void
language plpgsql volatile security definer set search_path = ''
as $$
declare
  b fin.bills;
  paid bigint;
  last_day date;
begin
  select * into b from fin.bills where id = p_bill for update;
  if not found then
    return;
  end if;
  select coalesce(sum(p.base_cents + p.discount_cents), 0), max(p.paid_on) into paid, last_day
  from fin.bill_payments p where p.bill_id = b.id and p.undone_at is null;
  update fin.bills
  set paid_cents = paid,
      paid_on = case when paid > 0 then last_day end,
      status = case
        when status in ('cancelled', 'renegotiated', 'written_off') then status
        when paid >= cents then 'paid'
        else 'open'
      end,
      remind_next_at = case when status in ('open') and paid < cents then remind_next_at end,
      updated_at = now()
  where id = b.id;
  perform private.finance_bill_attention(b.id);
  perform private.finance_person_overdue(b.id);
end
$$;
