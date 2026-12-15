-- The work of a bill's reminders at its stored instant (fin.bill_reminder; docs/PLANO.md 4.5): enqueued whenever the
-- instant is written, by whoever writes it (the bills' commands, the worker's rule, another part of the books that
-- writes a bill). A trigger after the bill is written.
create or replace function private.finance_bill_remind_enqueue() returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  perform private.enqueue('fin.bill_reminder', new.id::text, new.org_id, '{}'::jsonb, new.remind_next_at);
  return null;
end
$$;
