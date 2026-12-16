-- The channel of a case as it opens (private.case_channel_default; MK-A13).
drop trigger if exists cases_channel on cases.cases;
create trigger cases_channel before insert on cases.cases
  for each row execute function private.case_channel_default();
