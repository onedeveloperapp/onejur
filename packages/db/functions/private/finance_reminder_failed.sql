-- A reminder whose message failed for certain did not go (FI-037): its step is kept as failed, so the ladder never
-- says it went; a message of unknown fate (unconfirmed) stays as it is, counted as said and never sent again. The
-- send's own answer already moves the step (worker.message_sent); this follows the vendor's later word on a message
-- that had gone (a webhook's status). A trigger after a message's state changes.
create or replace function private.finance_reminder_failed() returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  update ops.outbound_notices
  set state = 'failed', reason = coalesce(left(new.error_code, 63), 'failed'), sent_at = null
  where id = new.notice_id and kind = 'fin.bill_reminder' and state in ('reserved', 'sending', 'sent');
  return null;
end
$$;
