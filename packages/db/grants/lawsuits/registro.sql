-- The lawsuit as a record (parity TB-017 to TB-020): a person approves the system, or names another, and confirms the
-- class through api; the worker proposes the class.
grant execute on function api.lawsuit_system_decide(uuid, boolean, text), api.lawsuit_class_confirm(uuid, text, text),
  api.lawsuit_system_name(uuid, text, text)
  to authenticated;
grant execute on function worker.class_target(uuid), worker.class_saved(uuid, text, text),
  worker.reconcile_class_propose()
to app_worker;
