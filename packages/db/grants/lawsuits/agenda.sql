-- The firm's Google calendar of hearings (TB-055): connected through api by who manages the firm; written by the worker.
grant execute on function api.calendar_pending_save(text), api.calendar_pending_take(text),
  api.calendar_connected(uuid, text, text) to authenticated;
grant execute on function worker.calendar_sync_target(uuid), worker.calendar_synced(uuid, text, text),
  worker.reconcile_calendar_sync() to app_worker;
grant execute on function api.firm_calendar() to authenticated;
