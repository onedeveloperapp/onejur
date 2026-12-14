-- What a judgment is worth and the ways after it (parity TB-067, TB-068): the lawyer decides the way through api; the
-- worker reads the rates, updates the amount and shows the ways.
grant execute on function api.judgment_path_decide(uuid, text) to authenticated;
grant execute on function worker.index_rates_saved(text, jsonb), worker.amount_target(uuid), worker.amount_saved(uuid, jsonb),
  worker.reconcile_amount_due(), worker.paths_target(uuid), worker.paths_saved(uuid, jsonb, text, text),
  worker.reconcile_judgment_paths()
to app_worker;
grant execute on function worker.embargos_decided(uuid) to app_worker;
