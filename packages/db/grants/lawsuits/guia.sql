-- The guide of a hearing (parity TB-051): written by the worker.
grant execute on function worker.hearing_brief_target(uuid), worker.hearing_brief_saved(uuid, jsonb, uuid, text),
  worker.reconcile_hearing_brief()
to app_worker;
