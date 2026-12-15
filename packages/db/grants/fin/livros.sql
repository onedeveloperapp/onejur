-- The books' base (docs/PLANO.md F10; FI-001 to FI-011, FI-077): who reads them and at which level, their opening, the
-- registers, the entries and the home, through api by the firm's people; the policies' helpers for whoever reads. The
-- tables are read by a person of the firm under their policies (the firm, the second factor and the books' level, the
-- cases' costs from the level "costs" up), as the cases' are; nobody writes one: every write is a command of api or a
-- function of the worker.
grant execute on function private.finance_level(), private.finance_reads(), private.finance_opened_on(uuid)
  to authenticated, app_server, app_worker;
grant select on fin.access, fin.firm_settings, fin.categories, fin.cost_centers, fin.accounts, fin.account_state,
  fin.statements, fin.statement_lines, fin.rules, fin.series, fin.bills, fin.bill_payments, fin.entries, fin.closings,
  fin.invoices, fin.budgets, fin.fee_terms, fin.case_finance, fin.case_costs, fin.fee_splits, fin.releases, fin.shares,
  fin.client_accounts, fin.client_papers to authenticated;
grant execute on function
  api.fin_open_books(date),
  api.fin_access_set(uuid, text),
  api.fin_people(),
  api.fin_category_save(uuid, text, text, text, text),
  api.fin_cost_center_save(uuid, text),
  api.fin_account_save(uuid, jsonb),
  api.fin_archive(text, uuid, text),
  api.fin_registers(),
  api.fin_entry_save(jsonb),
  api.fin_entry_cancel(uuid, text),
  api.fin_money_apart(uuid, boolean),
  api.fin_entries(text, text, int, int),
  api.fin_entry_counts(text),
  api.fin_home()
  to authenticated;
