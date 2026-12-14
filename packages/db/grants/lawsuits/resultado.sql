-- What each lawsuit came to (TB-063 to TB-069): read by the worker; confirmed or corrected, and a case opened again,
-- through api.
grant execute on function api.fact_decide(uuid, text, text), api.case_reopen(uuid) to authenticated;
grant execute on function worker.outcome_target(uuid), worker.outcome_saved(uuid, jsonb, text),
  worker.reconcile_outcome_read() to app_worker;
