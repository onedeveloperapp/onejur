-- The people who work in the firm and the month's payroll (docs/PLANO.md F11; parity TR-059, TR-061 to TR-063, TR-065,
-- TR-066, TR-073): what waits of the payroll, with the predicate of the hourly check (a month that ended and is still
-- open, for who enters in the books, from the first day of the month after); and the actions of the trail.
insert into ref.attention_kinds (kind, grp, icon, message_key, for_functions, needs, place, predicate) values
  ('work.payroll_open', 'equipe', 'dinheiro', 'equipe.folha.attention_open', null, array['books_operate'],
    '/equipe/folha', 'private.attention_payroll_open()'::regprocedure)
on conflict (kind) do update set grp = excluded.grp, icon = excluded.icon, message_key = excluded.message_key,
  for_functions = excluded.for_functions, needs = excluded.needs, place = excluded.place,
  predicate = excluded.predicate;

insert into ref.audit_actions (action, actor_types, description) values
  ('work.team_admitted', array['person'], 'Admitiu uma pessoa no time, pelo documento ou digitada.'),
  ('work.team_person_saved', array['person'], 'Mudou o vínculo, o cargo ou o centro de custo de uma pessoa do time.'),
  ('work.team_exit_registered', array['person'], 'Registrou a saída de uma pessoa do time, com o dia e o motivo.'),
  ('work.team_access_ended', array['system'], 'Tirou o acesso de uma pessoa ao escritório no dia da saída.'),
  ('work.payroll_read', array['system'], 'Pôs no mês as linhas do relatório da folha que leu.'),
  ('work.payroll_line_saved', array['person'], 'Mudou uma linha da folha do mês.'),
  ('work.payroll_closed', array['person'], 'Fechou a folha do mês e escreveu as contas a pagar dela.')
on conflict (action) do update set actor_types = excluded.actor_types, description = excluded.description;
