-- A bill to receive is looked at by the rule of the reminders again (FI-035, FI-036) whenever what it reads of the bill
-- changes: written, its day, its value, its client or its case changed, its reminders taken back, reopened by a payment
-- undone. With the firm's reminders on, its instant becomes now (the worker's rule then writes the real next one, or
-- none); a bill no longer reminded has none. A trigger before the bill is written.
create or replace function private.finance_bill_remind_mark() returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  if new.direction <> 'receive' then
    return new;
  end if;
  if new.status <> 'open' or new.cents <= new.paid_cents or new.remind_off_at is not null then
    new.remind_next_at := null;
  elsif (tg_op = 'INSERT'
         or new.due_on is distinct from old.due_on or new.cents is distinct from old.cents
         or new.person_id is distinct from old.person_id or new.case_id is distinct from old.case_id
         or old.remind_off_at is not null or old.status <> 'open')
        and exists (select 1 from fin.firm_settings s where s.org_id = new.org_id and s.reminders_on) then
    new.remind_next_at := now();
  end if;
  return new;
end
$$;
