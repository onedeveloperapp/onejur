-- The books' part of a case's fees and costs and the clients' money (docs/PLANO.md F10; FI-033, FI-041 to FI-066,
-- FI-090): through api by the firm's people (the terms, a case's fees, costs and splits, the money's path, the parts
-- passed on, held or of a minor, "Emitir", the alvará registered as received on the case's outcome card), the lists and
-- the case's money tab; by the client's link through the app's server role (the account they receive in, their
-- confirmation, the download of their papers); by the worker (the fees, the acts, the success, the release, its split
-- and the papers issued, each with its hourly net); the reading of the fee terms of the firm's contract asked again by
-- who decides, and read by the worker (FI-042).
grant execute on function
  api.fin_fee_terms_save(jsonb),
  api.fin_fee_terms_archive(uuid),
  api.fin_case_fees_save(uuid, jsonb),
  api.fin_fee_split_save(uuid, jsonb),
  api.fin_fee_split_end(uuid, text),
  api.fin_case_cost_save(uuid, jsonb),
  api.fin_case_cost_absorb(uuid, text),
  api.fin_money_path_set(text),
  api.fin_case_money_path_set(uuid, text),
  api.fin_share_paid(uuid, date),
  api.fin_share_hold(uuid, text),
  api.fin_share_minor(uuid, text),
  api.fin_paper_issue(uuid),
  api.fin_shares(text, uuid, int, int),
  api.fin_share_counts(),
  api.fin_money_settings(),
  api.fee_terms_read_ask(),
  api.case_tab_dinheiro(uuid),
  api.fact_received(uuid, uuid, date, bigint)
to authenticated;
grant execute on function
  api.link_money_account(text, text, jsonb),
  api.link_money_confirm(text, uuid),
  api.link_paper_file(text, uuid)
to app_server;
grant execute on function
  worker.fin_paper_target(uuid),
  worker.fin_paper_reserve(uuid, bigint),
  worker.fin_paper_issued(uuid, uuid, text, text),
  worker.fin_paper_failed(uuid, text),
  worker.reconcile_fin_paper(),
  worker.fin_fees_target(uuid),
  worker.fin_fees_save(uuid, uuid, jsonb, text),
  worker.reconcile_fin_fees(),
  worker.fin_act_fee_target(text),
  worker.fin_act_fee_save(text, bigint, text),
  worker.reconcile_fin_act_fee(),
  worker.fin_success_target(uuid),
  worker.fin_success_save(uuid, bigint, text),
  worker.reconcile_fin_success(),
  worker.fin_release_received(uuid),
  worker.reconcile_fin_release(),
  worker.fin_split_target(uuid),
  worker.fin_split_save(uuid, text, jsonb, date, bigint, text),
  worker.reconcile_fin_split(),
  worker.fee_terms_read_target(uuid),
  worker.fee_terms_read_done(uuid, uuid, text, text, text, jsonb, text[], text[], text),
  worker.reconcile_fee_terms_reading()
to app_worker;
