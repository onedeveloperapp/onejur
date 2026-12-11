-- The cases of a firm and the people they are for (docs/PLANO.md F3): a person of the firm reads them under their
-- policies through the definer reads of api; nobody writes a table: every write is a command of api or a function of
-- the worker, and the worker reads a case's facts and stores its state.
grant select on cases.cases, cases.parties, cases.case_state to authenticated;
grant select on core.people to authenticated;
grant execute on function api.case_choices() to authenticated;
grant execute on function api.open_case(uuid, jsonb, jsonb, text) to authenticated;
grant execute on function api.cases_list(text, uuid, text, int, int) to authenticated;
grant execute on function api.cases_counts(uuid) to authenticated;
grant execute on function api.case_top(uuid) to authenticated;
grant execute on function
  worker.case_facts(uuid),
  worker.case_state_save(uuid, jsonb, bigint),
  worker.reconcile_case_state()
to app_worker;
-- The client's link (parity CA-063): made, sent and ended by a person of the firm; the page by token is read by the
-- app's server role, which never holds a session.
grant execute on function api.client_link_make(uuid) to authenticated;
grant execute on function api.client_link_sent(uuid, text) to authenticated;
grant execute on function api.client_link_end_now(uuid) to authenticated;
grant execute on function api.link_view(text, boolean) to app_server;
-- What the case asks of its client and the documents that answer it (parity CA-036 to CA-040, CA-071): read by a
-- person of the firm through the card's definer read and under the policies; sent by the client through the link's
-- commands, held by the app's server role; decided by a person, or by OneJur in the worker's check.
grant select on cases.needs, docs.case_documents to authenticated;
grant execute on function api.case_documents(uuid) to authenticated;
grant execute on function api.case_document_decide(uuid, boolean, text) to authenticated;
grant execute on function
  api.link_upload_reserve(text, uuid, text, text, bigint),
  api.link_upload_finish(text, uuid),
  api.link_not_have(text, uuid)
to app_server;
grant execute on function
  worker.case_document_target(uuid),
  worker.case_document_checked(uuid, text, uuid, uuid, text, jsonb),
  worker.case_document_decided(uuid),
  worker.reconcile_case_document_decided(),
  worker.reconcile_case_document_check()
to app_worker;
