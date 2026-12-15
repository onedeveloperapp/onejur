-- The bills and the reminders of payment (docs/PLANO.md F10; FI-010, FI-023 to FI-040, FI-A03): the list, its counts and
-- numbers, one bill for its panels and how the client pays the firm, read through api by the firm's people under the
-- books' level; the bills' commands, the reminders' switch and the old bills' import through api; the reminders, the
-- series and their nets in the worker.
grant execute on function
  api.fin_bills(text, text, text, int, int),
  api.fin_bill_counts(text),
  api.fin_bill_numbers(),
  api.fin_bill(uuid),
  api.fin_payment_info(),
  api.fin_bill_save(uuid, jsonb),
  api.fin_bill_pay(uuid, jsonb),
  api.fin_payment_split(uuid, bigint, bigint),
  api.fin_bill_renegotiate(uuid, jsonb, text),
  api.fin_bill_close(uuid, text, text),
  api.fin_bill_reminder_set(uuid, jsonb),
  api.fin_payment_info_save(jsonb),
  api.fin_reminders_set(boolean),
  api.fin_series_stop(uuid, text),
  api.fin_bills_import(uuid, text, jsonb),
  api.fin_bills_import_undo(uuid, text),
  api.fin_read_document(uuid, text, text)
  to authenticated;
grant execute on function
  worker.reconcile_bill_reminder(),
  worker.bill_reminder_target(uuid),
  worker.bill_reminder_write(uuid, text, text, date, text),
  worker.fin_series_firms(),
  worker.fin_series_target(uuid),
  worker.fin_series_write(uuid, jsonb, jsonb, text)
  to app_worker;
