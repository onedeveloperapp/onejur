-- The publications of the DJEN and the deadlines (TB-023 to TB-046): read and acted on through api by the firm's people;
-- read, kept and counted by the worker. No table is read directly: a publication's text and OneJur's reading of it
-- reach a screen only through the rows api shapes.
grant execute on function api.firm_publications(text, text, int), api.firm_deadlines(text, int), api.case_court(uuid),
  api.publication_triage(uuid, text), api.publication_ack(uuid), api.publication_settle_deadline(uuid, uuid, text),
  api.djen_read_now(uuid), api.deadline_save(uuid, jsonb), api.deadline_confirm(uuid, date, text),
  api.deadline_close(uuid, text, text), api.deadline_recount(uuid, date) to authenticated;
grant execute on function worker.reconcile_djen_capture(), worker.djen_capture_target(uuid, uuid),
  worker.djen_stand_in(text, text, date, date), worker.djen_capture_save(uuid, uuid, jsonb, date),
  worker.djen_capture_end(uuid, uuid, text), worker.reconcile_publication_read(),
  worker.reconcile_history_publication_read(), worker.publication_read_target(uuid),
  worker.publication_read_save(uuid, jsonb), worker.reconcile_deadline_count(), worker.deadline_count_target(uuid),
  worker.deadline_counted(uuid, jsonb, date, text) to app_worker;
-- The hearings and the sessions of judgment (TB-049 to TB-057).
grant execute on function api.hearing_save(uuid, uuid, jsonb), api.hearing_attendee(uuid, uuid, uuid, jsonb),
  api.hearing_result(uuid, jsonb), api.session_save(uuid, jsonb), api.session_oral(uuid, text) to authenticated;
-- The firm's list of who goes to a hearing with no account (TB-111).
grant execute on function api.hearing_contacts(), api.hearing_contact_save(uuid, text, text),
  api.hearing_contact_remove(uuid) to authenticated;
grant execute on function worker.reconcile_session_limit(), worker.session_limit_target(uuid),
  worker.session_limit_saved(uuid, jsonb, text) to app_worker;
