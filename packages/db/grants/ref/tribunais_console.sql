-- The operator's consoles of the courts and of the forensic calendar (parity TB-108, TB-109, TB-015a): the operator
-- alone, at aal2 (each function checks it again).
grant execute on function admin.courts_console(), admin.calendar_days(text, int),
  admin.calendar_day_save(text, date, text, text), admin.calendar_day_remove(uuid),
  admin.calendar_year_check(text, int, text, text), admin.screen_system_save(text, text[], text, date, boolean),
  admin.screen_map_retire(uuid),
  admin.machine_channel_save(text, text, text, text, text, boolean, boolean, boolean, jsonb, text)
to operator;
-- The X-ray of an OAB registration (parity TB-035): asked and read by the operator, read from the DJEN by the worker.
grant execute on function admin.xray_ask(text, text, int), admin.xray_read(uuid) to operator;
grant execute on function worker.xray_target(uuid), worker.xray_saved(uuid, jsonb, text, jsonb),
  worker.reconcile_djen_xray() to app_worker;
-- A firm's own X-ray, for its setup's areas (TB-035).
grant execute on function api.firm_xray(), api.firm_xray_ask() to authenticated;
