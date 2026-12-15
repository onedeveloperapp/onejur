-- The books' part "relatorios" (docs/PLANO.md F10; FI-012, FI-013, FI-067 to FI-076, FI-079, FI-082): the report of a
-- month and the 13 weeks, the budget, the closing and its reopening, the invoices, the accountant and the package, the
-- files of the entries and the late values of the Hoje, through api by the firm's people; OneJur's closing on the 25th,
-- the package's e-mail and the nightly check through worker, by the worker alone. The retention's eraser is called by
-- worker.retention, and the helpers by the functions above.
grant execute on function
  api.fin_report(date),
  api.fin_forecast(),
  api.fin_budget_save(date, jsonb, int),
  api.fin_month_close(date),
  api.fin_month_reopen(date, text),
  api.fin_invoices(date),
  api.fin_invoice_record(uuid, jsonb),
  api.fin_invoice_read(uuid, uuid),
  api.fin_accountant(),
  api.fin_accountant_save(jsonb),
  api.fin_accountant_remove(),
  api.fin_package(date),
  api.fin_package_send(date),
  api.fin_package_sends(date),
  api.fin_entries_export(text, text, text),
  api.fin_overdue()
  to authenticated;
grant execute on function
  worker.finance_close_candidates(date),
  worker.finance_close_month(uuid, date, text),
  worker.finance_closing_next(timestamptz),
  worker.finance_package_read(uuid, text, uuid),
  worker.finance_package_done(bigint, text, text),
  worker.reconcile_accountant_package(),
  worker.finance_reconcile()
  to app_worker;
