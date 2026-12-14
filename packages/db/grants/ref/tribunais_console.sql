-- The operator's consoles of the courts and of the forensic calendar (parity TB-108, TB-109, TB-015a): the operator
-- alone, at aal2 (each function checks it again).
grant execute on function admin.courts_console(), admin.calendar_days(text, int),
  admin.calendar_day_save(text, date, text, text), admin.calendar_day_remove(uuid),
  admin.calendar_year_check(text, int, text, text), admin.screen_system_save(text, text[], text, date, boolean),
  admin.screen_map_retire(uuid)
to operator;
