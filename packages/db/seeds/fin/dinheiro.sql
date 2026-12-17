-- The books' part of a case's fees and costs and the clients' money (docs/PLANO.md F10; FI-033, FI-041 to FI-066,
-- FI-090): what waits of it, the actions of its trail and its numbers. The kinds of work are generated from
-- apps/web/src/domains/financeiro/work/kinds.dinheiro.ts (seeds/_gerado/ops.job_kinds.sql).
insert into ref.attention_kinds (kind, grp, icon, message_key, for_functions, needs, place, predicate) values
  ('fin.recibo_espera', 'financeiro', 'dinheiro', 'financeiro.dinheiro.attention.receipt_wait', null, array['books'],
    null, 'private.attention_fin_receipt_wait()'::regprocedure),
  ('fin.prestacao_espera', 'financeiro', 'dinheiro', 'financeiro.dinheiro.attention.statement_wait', null,
    array['books'], '/financeiro/repasses?ver=repassadas', 'private.attention_fin_statement_wait()'::regprocedure),
  ('fin.honorarios_faltando', 'financeiro', 'dinheiro', 'financeiro.dinheiro.attention.fees_missing', null,
    array['books'], null, 'private.attention_fin_fees_missing()'::regprocedure),
  ('fin.repasse', 'financeiro', 'dinheiro', 'financeiro.dinheiro.attention.transfer', null, array['books'],
    '/financeiro/repasses', 'private.attention_fin_transfer()'::regprocedure),
  ('fin.parte_retida', 'financeiro', 'dinheiro', 'financeiro.dinheiro.attention.held',
    array['socio']::core.firm_function[], array['books'], '/financeiro/repasses?ver=retidas',
    'private.attention_fin_held()'::regprocedure),
  ('fin.parte_de_menor', 'financeiro', 'dinheiro', 'financeiro.dinheiro.attention.minor',
    array['socio', 'advogado']::core.firm_function[], array['books'], '/financeiro/repasses?ver=retidas',
    'private.attention_fin_minor()'::regprocedure)
on conflict (kind) do update set grp = excluded.grp, icon = excluded.icon, message_key = excluded.message_key,
  for_functions = excluded.for_functions, needs = excluded.needs, place = excluded.place,
  predicate = excluded.predicate;

insert into ref.audit_actions (action, actor_types, description) values
  ('fin.fee_terms_saved', array['person'], 'Confirmou os termos de honorários do escritório para um recorte.'),
  ('fin.fee_terms_read_asked', array['person'], 'Pediu ao OneJur que lesse de novo os honorários do contrato do escritório.'),
  ('fin.fee_terms_read', array['system'], 'O OneJur leu os honorários do contrato do escritório para quem decide conferir.'),
  ('fin.fee_terms_archived', array['person'], 'Tirou os termos de honorários de um recorte.'),
  ('fin.case_fees_set', array['person', 'system'], 'Definiu os honorários de um caso.'),
  ('fin.fees_written', array['system'], 'Escreveu honorários de um caso como contas a receber.'),
  ('fin.fee_split_saved', array['person'], 'Dividiu os honorários de um caso com outro advogado.'),
  ('fin.fee_split_ended', array['person'], 'Encerrou a divisão de honorários de um caso.'),
  ('fin.case_cost_saved', array['person'], 'Registrou um custo do caso.'),
  ('fin.case_cost_absorbed', array['person'], 'Absorveu um custo do caso com o motivo.'),
  ('fin.money_path_set', array['person'], 'Disse o caminho do dinheiro liberado do escritório.'),
  ('fin.case_money_path_set', array['person'], 'Disse o caminho do dinheiro liberado de um caso.'),
  ('fin.release_read', array['person', 'system'], 'Leu no extrato o dinheiro de um alvará.'),
  ('fin.release_split', array['system'], 'Dividiu o dinheiro de um alvará entre os autores.'),
  ('fin.transfer_read', array['person', 'system'], 'Leu no extrato o repasse de uma parte ao cliente.'),
  ('fin.share_paid', array['person'], 'Registrou o repasse de uma parte ao cliente.'),
  ('fin.share_hold_decided', array['person'], 'Decidiu uma parte retida do dinheiro de um cliente.'),
  ('fin.share_minor_order', array['person'], 'Registrou a ordem do juiz sobre a parte de um menor.'),
  ('fin.paper_asked', array['person'], 'Pediu a emissão de um recibo ou de uma prestação de contas.'),
  ('fin.paper_issued', array['system'], 'Emitiu um recibo ou uma prestação de contas ao cliente.'),
  ('fin.client_account_given', array['client'], 'O cliente disse a conta onde recebe.'),
  ('fin.client_confirmed', array['client'], 'O cliente confirmou que recebeu a parte dele.'),
  ('lawsuits.fact_received', array['person'], 'Registrou um alvará como recebido.')
on conflict (action) do update set actor_types = excluded.actor_types, description = excluded.description;

-- client_money: the clients' money's numbers (rule 4). transfer_days the business days of the court's calendar a part
-- is passed on in, OneJur's proposal that no law sets (FI-057, D10). How the statement reads an alvará's money is the
-- conciliation's (seeds/fin/extrato.sql).
insert into ref.settings (key, value) values
  ('client_money', '{"transfer_days": 5}'::jsonb)
on conflict (key) do nothing;
