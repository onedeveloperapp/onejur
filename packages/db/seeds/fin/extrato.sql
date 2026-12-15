-- The books' part "extrato" (docs/PLANO.md F10; FI-014 to FI-022, FI-025, FI-060): what waits of the statements, the
-- actions of the trail, the conciliation's numbers and the purpose of a statement sent as a PDF.
insert into ref.attention_kinds (kind, grp, icon, message_key, for_functions, needs, place, predicate) values
  ('fin.linhas_esperando', 'financeiro', 'dinheiro', 'financeiro.extrato.attention_lines', null, array['books'],
    '/financeiro/conciliacao', 'private.attention_fin_lines()'::regprocedure),
  ('fin.extrato_atrasado', 'financeiro', 'dinheiro', 'financeiro.extrato.attention_late', null, array['books'],
    '/financeiro/conciliacao', 'private.attention_fin_statement_late()'::regprocedure)
on conflict (kind) do update set grp = excluded.grp, icon = excluded.icon, message_key = excluded.message_key,
  for_functions = excluded.for_functions, needs = excluded.needs, place = excluded.place,
  predicate = excluded.predicate;

insert into ref.audit_actions (action, actor_types, description) values
  ('fin.statement_begun', array['person'], 'Começou a importar um extrato de uma conta do escritório.'),
  ('fin.statement_lines_added', array['person'], 'Enviou uma página das linhas de um extrato.'),
  ('fin.statement_imported', array['person'], 'Terminou de importar um extrato.'),
  ('fin.statement_removed', array['person'], 'Removeu um extrato importado por engano, com o motivo.'),
  ('fin.line_decided', array['person'], 'Decidiu uma linha do extrato.'),
  ('fin.line_undone', array['person'], 'Desfez o que foi decidido de uma linha do extrato.'),
  ('fin.lines_decided', array['system', 'ai'], 'Decidiu linhas de um extrato pela regra da conciliação.'),
  ('fin.lines_categorized', array['system', 'ai'], 'Leu pela IA as linhas de um extrato que a regra não decidiu.'),
  ('fin.statement_pdf_read', array['system', 'ai'], 'Leu um extrato em PDF que fechou com os saldos do documento.'),
  ('fin.statement_pdf_refused', array['system', 'ai'], 'Leu um extrato em PDF que não fechou, e nada entrou.')
on conflict (action) do update set actor_types = excluded.actor_types, description = excluded.description;

-- finance_lines: the conciliation's numbers (rule 4), read by the rule conciliacao-v1 (packages/rules) and the
-- commands. match_days and transfer_days how far apart an entry by hand and the two legs of a transfer may be;
-- bill_days_before, bill_days_after, bill_extra_percent and bill_discount_percent the window and the bands of a bill a
-- line pays (FI-025); release_days and release_band_percent how old an expected alvará may be and how far above its
-- ordered value a credit still fits it (FI-060); lines_per_call how many lines a page of an import takes;
-- ai_lines_per_run how many lines the AI reads in one run (at most 60); rule_statements how many statements OneJur goes
-- over again when a person keeps a rule.
insert into ref.settings (key, value) values
  ('finance_lines', '{"match_days": 5, "transfer_days": 2, "bill_days_before": 30, "bill_days_after": 60,
    "bill_extra_percent": 20, "bill_discount_percent": 10, "release_days": 180, "release_band_percent": 25,
    "lines_per_call": 500, "ai_lines_per_run": 40, "rule_statements": 50}'::jsonb)
on conflict (key) do nothing;

-- A statement or a card bill the firm sends as a PDF for OneJur to read (FI-016): only a PDF, taken back a day after
-- it was sent, the statement keeping its lines and never the file.
insert into ref.file_purposes (purpose, people, max_bytes, mimes, take_back_hours, description) values
  ('books_statement', true, 10485760, array['application/pdf'], 24,
   'Um extrato ou uma fatura de cartão em PDF que o OneJur lê para os livros.')
on conflict (purpose) do nothing;
