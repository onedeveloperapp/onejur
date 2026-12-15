-- The reminders of a bill to receive follow the bill (FI-035, FI-036): what the rule reads changed, the bill's instant
-- becomes now (private.finance_bill_remind_mark); an instant written enqueues the work at it
-- (private.finance_bill_remind_enqueue). And a reminder whose message failed for certain did not go (FI-037).
drop trigger if exists bills_remind_mark on fin.bills;
create trigger bills_remind_mark before insert or update on fin.bills
  for each row execute function private.finance_bill_remind_mark();
drop trigger if exists bills_remind_enqueue on fin.bills;
create trigger bills_remind_enqueue after insert or update on fin.bills
  for each row
  when (new.remind_next_at is not null)
  execute function private.finance_bill_remind_enqueue();
drop trigger if exists messages_reminder_failed on msg.messages;
create trigger messages_reminder_failed after update of state on msg.messages
  for each row
  when (new.state = 'failed' and old.state is distinct from 'failed' and new.notice_id is not null)
  execute function private.finance_reminder_failed();
