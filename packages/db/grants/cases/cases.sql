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
