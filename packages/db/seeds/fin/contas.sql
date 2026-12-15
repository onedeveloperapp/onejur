-- The bills and the reminders of payment (docs/PLANO.md F10; FI-023 to FI-040, FI-A03): what waits of a bill, with the
-- predicates of the hourly check; the actions of the trail; and the numbers of the bills (finance_bills): soon_days how
-- many days before its day a bill to pay shows ("Hoje e próximos dias"); old_years and old_warn_months, the five years
-- in which fees may be charged (Estatuto da Advocacia, art. 25) and how many months before them a receivable is said to
-- be near them; series_months, series_spread_percent and series_ahead_days, the rule serie-v1's; import_lines_most the
-- most lines a batch of old bills takes.
insert into ref.attention_kinds (kind, grp, icon, message_key, for_functions, needs, place, predicate) values
  ('fin.conta_a_pagar', 'financeiro', 'dinheiro', 'financeiro.contas.attention_pay', null, array['books'],
    '/financeiro/contas?ver=pagar', 'private.attention_fin_conta_a_pagar()'::regprocedure),
  ('fin.a_cobrar', 'financeiro', 'dinheiro', 'financeiro.contas.attention_charge', null, array['books'],
    '/financeiro/contas?ver=cobrar', 'private.attention_fin_a_cobrar()'::regprocedure),
  ('fin.lembretes_terminaram', 'financeiro', 'dinheiro', 'financeiro.contas.attention_ended', null,
    array['decides', 'books'], '/financeiro/contas?ver=cobrar',
    'private.attention_fin_lembretes_terminaram()'::regprocedure)
on conflict (kind) do update set grp = excluded.grp, icon = excluded.icon, message_key = excluded.message_key,
  for_functions = excluded.for_functions, needs = excluded.needs, place = excluded.place,
  predicate = excluded.predicate;

insert into ref.audit_actions (action, actor_types, description) values
  ('fin.bill_saved', array['person'], 'Escreveu uma conta a pagar ou a receber à mão.'),
  ('fin.bill_paid', array['person'], 'Registrou o pagamento ou o recebimento de uma conta à mão.'),
  ('fin.payment_split', array['person'], 'Separou a multa e os juros de um pagamento.'),
  ('fin.bill_renegotiated', array['person'], 'Renegociou uma conta em parcelas.'),
  ('fin.bill_cancelled', array['person'], 'Cancelou uma conta com o motivo.'),
  ('fin.bill_written_off', array['person'], 'Deu baixa numa conta a receber com o motivo.'),
  ('fin.bill_reminder_set', array['person'], 'Disse a quem uma conta lembra, o link dela ou que não lembra.'),
  ('fin.payment_info_saved', array['person'], 'Disse como o cliente paga o escritório.'),
  ('fin.payment_info_removed', array['person'], 'Tirou como o cliente paga o escritório.'),
  ('fin.reminders_set', array['person'], 'Ligou ou desligou os lembretes de pagamento.'),
  ('fin.series_stopped', array['person'], 'Parou uma série de contas do OneJur com o motivo.'),
  ('fin.bills_imported', array['person'], 'Trouxe contas em aberto do sistema anterior.'),
  ('fin.bills_import_undone', array['person'], 'Desfez as contas trazidas do sistema anterior.'),
  ('fin.bill_reminder_sent', array['system'], 'Lembrou o cliente de uma conta, em nome do escritório.'),
  ('fin.bill_reminders_ended', array['system'], 'Terminou os lembretes de uma conta sem pagamento.'),
  ('fin.series_written', array['system'], 'Fez séries de contas e escreveu as contas delas.')
on conflict (action) do update set actor_types = excluded.actor_types, description = excluded.description;

insert into ref.settings (key, value) values
  ('finance_bills', '{"soon_days": 7, "old_years": 5, "old_warn_months": 6, "series_months": 3,
    "series_spread_percent": 20, "series_ahead_days": 31, "import_lines_most": 20000}'::jsonb)
on conflict (key) do nothing;
