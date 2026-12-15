-- The books' reports, the closing, the accountant and the books' edges (docs/PLANO.md F10; FI-012, FI-013, FI-067 to
-- FI-076, FI-079, FI-080, FI-082, FI-088): the actions of the trail, the numbers of the configuration and the class of
-- the books in what OneJur keeps and for how long.
insert into ref.audit_actions (action, actor_types, description) values
  ('fin.month_closed', array['person', 'system'], 'Fechou um mês dos livros: uma pessoa, ou o OneJur no dia 25.'),
  ('fin.month_reopened', array['person'], 'Reabriu um mês fechado dos livros, com o motivo.'),
  ('fin.budget_saved', array['person'], 'Escreveu o orçamento de um mês, e dos seguintes que pediu.'),
  ('fin.entries_exported', array['person'], 'Tirou os lançamentos como arquivo, com o formato e quantos.'),
  ('fin.invoice_recorded', array['person'], 'Registrou a nota fiscal que o escritório emitiu de um honorário recebido.'),
  ('fin.accountant_saved', array['person'], 'Cadastrou o contador do escritório.'),
  ('fin.accountant_removed', array['person'], 'Tirou o contador do escritório.'),
  ('fin.package_sent', array['person'], 'Mandou o pacote de um mês ao contador do escritório.')
on conflict (action) do update set actor_types = excluded.actor_types, description = excluded.description;

-- finance_reports: the books' reports' own numbers (rule 4). export_rows the most rows a file of the entries holds
-- (FI-012); package_daily how many packages a firm sends its accountant a day (FI-075). The day's limit of the files
-- of the entries and the years the books keep who a movement was of are the base's (finance.exports_daily,
-- finance.keep_years). alert_finance_reconciled: how many accounts whose state drifted, found by the nightly check,
-- make an alert to the operators (private.alerts_raise).
insert into ref.settings (key, value) values
  ('finance_reports', '{"export_rows": 20000, "package_daily": 10}'::jsonb),
  ('alert_finance_reconciled', '1'::jsonb)
on conflict (key) do nothing;

-- The class of the books (FI-013, the rule guarda-v1; D10, which the curator still confirms): past six years from the
-- day of the movement itself, an entry and a line of a bank's statement forget who and what they were of; the value,
-- the day, the account and the category stay. The term is the longer of this and finance.keep_years.
insert into ops.retention_policies (class, domain, name, keep, setting, action, basis, applied_by, eraser) values
  ('livros', 'financeiro', 'Quem e o quê de cada movimento dos livros', interval '6 years', null, 'clear',
    'Regra guarda-v1: seis anos do dia do movimento, nunca do último movimento do cliente nem mais longo para um menor '
    || '(D10, o curador confirma). Valor, dia, conta e categoria ficam, como pede o registro fiscal.',
    'ops.retention', 'worker.erase_books_identity(timestamptz)'::regprocedure)
on conflict (class) do update set domain = excluded.domain, name = excluded.name, keep = excluded.keep,
  setting = excluded.setting, action = excluded.action, basis = excluded.basis, applied_by = excluded.applied_by,
  eraser = excluded.eraser;
