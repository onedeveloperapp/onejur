-- The batches on the court's screen (parity TB-088 to TB-097): OneJur's browser (app_worker) takes a batch, files its
-- lawsuits and checks a court login; the lawyer confirms a held summary, says a filing never got there, and finds where
-- the court's code is sealed, through api.
grant execute on function api.submission_confirm(uuid), api.submission_not_filed(uuid), api.batch_code_place(uuid)
  to authenticated;
grant execute on function
  worker.screen_batch_start(uuid, text), worker.screen_batch_keep(uuid, int), worker.screen_batch_next(uuid, int),
  worker.screen_to_send(uuid), worker.screen_submission_sending(uuid, int), worker.screen_submission_at_court(uuid, int),
  worker.screen_submission_hold(uuid, int, uuid), worker.screen_submission_state(uuid),
  worker.screen_path_save(uuid, int, jsonb), worker.screen_submission_result(uuid, int, text, text, uuid, text),
  worker.screen_batch_finish(uuid, int, text), worker.screen_batch_code_ask(uuid, int, text),
  worker.screen_batch_code_taken(uuid, int), worker.screen_batch_status(uuid, int),
  worker.screen_file_reserve(uuid, int, text, text, bigint, text),
  worker.login_check_target(uuid), worker.login_checked(uuid, text), worker.reconcile_login_check(),
  worker.reconcile_browser_batch()
to app_worker;
-- The batches through the court's channel for machines (D53; parity TB-078): OneJur's browser takes one, sends each
-- lawsuit by the MNI and keeps what the court answered.
grant execute on function
  worker.mni_batch_start(uuid), worker.mni_submission_result(uuid, int, text, text, text, uuid, text),
  worker.reconcile_mni_batch()
to app_worker;
