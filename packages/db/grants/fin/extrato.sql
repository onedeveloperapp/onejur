-- The books' part "extrato" (docs/PLANO.md F10; FI-014 to FI-022): the import of a statement, the decision and the
-- undoing of its lines and their reads, through api by the firm's people; the conciliation's rule, the AI's reading and
-- the PDF's reading through worker, by the worker alone.
grant execute on function
  api.fin_statement_begin(uuid, jsonb),
  api.fin_statement_lines_add(uuid, jsonb),
  api.fin_statement_finish(uuid),
  api.fin_statement_remove(uuid, text),
  api.fin_line_decide(uuid, jsonb),
  api.fin_line_undo(uuid),
  api.fin_statements(),
  api.fin_lines(text, uuid, int, int),
  api.fin_line_counts(uuid),
  api.fin_line_candidates(uuid)
  to authenticated;
grant execute on function
  worker.decide_lines_target(uuid),
  worker.lines_decided(uuid, jsonb),
  worker.reconcile_decide_lines(),
  worker.categorize_target(uuid),
  worker.lines_categorized(uuid, uuid, jsonb, uuid[]),
  worker.reconcile_categorize_lines(),
  worker.statement_pdf_target(uuid),
  worker.statement_pdf_read(uuid, uuid, text, bigint, jsonb),
  worker.reconcile_read_statement_pdf()
  to app_worker;
