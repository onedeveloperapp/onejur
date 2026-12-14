-- The DJEN watched and read by a lawsuit's number (parity TB-015, TB-030, TB-086): the lawyer asks a history through
-- api; the worker looks at the DJEN, reads the history and finds a lost filing's number.
grant execute on function api.djen_history_ask(uuid) to authenticated;
grant execute on function
  worker.djen_probe_target(), worker.djen_probe_saved(text, date, boolean, int, int, int, jsonb, text),
  worker.djen_history_target(uuid), worker.djen_history_saved(uuid, jsonb, text),
  worker.lookup_djen_target(uuid), worker.lookup_djen_saved(uuid, text), worker.reconcile_lookup_djen(),
  worker.djen_stand_in_process(text), worker.reconcile_djen_history()
to app_worker;
grant execute on function api.firm_djen_lawsuits() to authenticated;
