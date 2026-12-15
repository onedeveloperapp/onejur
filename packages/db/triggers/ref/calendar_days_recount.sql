-- A day of a court's calendar that changed counts again the deadlines that read it (private.calendar_day_recount;
-- parity TB-006). Only the day, its court, its kind or its reach change a count, never who wrote it.
drop trigger if exists calendar_days_recount on ref.calendar_days;
create trigger calendar_days_recount
  after insert or delete or update of court, day, kind, systems, comarcas, proceeding_kinds on ref.calendar_days
  for each row execute function private.calendar_day_recount();
