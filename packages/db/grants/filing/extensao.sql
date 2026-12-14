-- The lawyer's extension (parity TB-098 to TB-101): the lawyer asks the code and ends a link through api; the app's
-- server takes a link and answers each call of the extension by its token; the worker reads a court's screen asked.
grant execute on function api.extension_link_begin(text), api.extension_link_end(uuid) to authenticated;
grant execute on function api.extension_link_take(text, text, text, text), api.extension_call(text, text, text, jsonb)
  to app_server;
grant execute on function worker.screen_plan_target(uuid), worker.screen_plan_saved(uuid, jsonb, text),
  worker.reconcile_screen_plan()
to app_worker;
