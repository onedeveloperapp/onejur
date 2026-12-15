-- A closed month refuses a person's entry and cancellation on every path (FI-072; private.finance_entries_closed_month).
drop trigger if exists entries_closed_month on fin.entries;
create trigger entries_closed_month before insert or update on fin.entries
  for each row execute function private.finance_entries_closed_month();
