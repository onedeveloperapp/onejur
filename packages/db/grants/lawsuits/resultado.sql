-- What each lawsuit came to (TB-063 to TB-069): read by the worker; confirmed or corrected, and a case opened again,
-- through api.
grant execute on function api.fact_decide(uuid, text, text), api.case_reopen(uuid) to authenticated;
grant execute on function worker.outcome_target(uuid), worker.outcome_saved(uuid, jsonb, text),
  worker.reconcile_outcome_read() to app_worker;
-- Whether a decision is the judgment (parity TB-028): asked by the worker, said by a person.
grant execute on function api.publication_judgment(uuid, boolean, text) to authenticated;
grant execute on function worker.judgment_ask(uuid) to app_worker;
