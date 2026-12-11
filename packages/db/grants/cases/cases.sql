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
