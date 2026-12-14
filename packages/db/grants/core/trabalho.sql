-- What OneJur did for the firm (parity TR-005, TR-049, TR-050): the page and the Hoje's line read through api; the
-- estimates written by who decides; the month's summary rewritten by the worker. The firm's estimates are read only
-- through api.work_page.
grant execute on function api.work_page(), api.work_timeline(timestamptz),
  api.work_estimates_save(jsonb, boolean, int) to authenticated;
-- The Hoje's reads (TR-003, TR-006, TR-008, TR-009), each part on its own.
grant execute on function api.home_numbers(timestamptz, timestamptz), api.home_week(), api.home_cases()
  to authenticated;
grant execute on function worker.work_rollup() to app_worker;
-- The night's summary (TR-002): asked and read by the person; counted and saved by the worker.
grant execute on function api.night_summary_ask(), api.night_summary_mine() to authenticated;
grant execute on function worker.night_summary_target(uuid), worker.night_summary_saved(uuid, jsonb, jsonb, uuid, text),
  worker.reconcile_night_summary() to app_worker;
