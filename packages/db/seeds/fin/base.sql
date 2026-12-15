-- The books' base (docs/PLANO.md F10; FI-001 to FI-011): what waits of a client's money not set apart, the actions of
-- the trail and the numbers of the configuration. Each part of the books adds its own in a file of this folder.
insert into ref.attention_kinds (kind, grp, icon, message_key, for_functions, needs, place, predicate) values
  ('fin.dinheiro_a_separar', 'financeiro', 'dinheiro', 'financeiro.attention_apart', null, array['books'],
    '/financeiro/lancamentos?ver=separar', 'private.attention_fin_apart()'::regprocedure)
on conflict (kind) do update set grp = excluded.grp, icon = excluded.icon, message_key = excluded.message_key,
  for_functions = excluded.for_functions, needs = excluded.needs, place = excluded.place,
  predicate = excluded.predicate;

insert into ref.audit_actions (action, actor_types, description) values
  ('fin.books_opened', array['person'], 'Abriu os livros do escritório.'),
  ('fin.books_moved', array['person'], 'Mudou o primeiro dia dos livros antes de qualquer lançamento.'),
  ('fin.access_set', array['person'], 'Deu a uma pessoa o nível com que lê os livros.'),
  ('fin.category_saved', array['person'], 'Escreveu uma categoria do plano de contas.'),
  ('fin.category_archived', array['person'], 'Arquivou uma categoria do plano de contas.'),
  ('fin.category_restored', array['person'], 'Trouxe de volta uma categoria do plano de contas.'),
  ('fin.cost_center_saved', array['person'], 'Escreveu um centro de custo.'),
  ('fin.cost_center_archived', array['person'], 'Arquivou um centro de custo.'),
  ('fin.cost_center_restored', array['person'], 'Trouxe de volta um centro de custo.'),
  ('fin.account_saved', array['person'], 'Escreveu uma conta do escritório nos livros.'),
  ('fin.account_archived', array['person'], 'Arquivou uma conta do escritório nos livros.'),
  ('fin.account_restored', array['person'], 'Trouxe de volta uma conta do escritório nos livros.'),
  ('fin.entry_written', array['person'], 'Escreveu um lançamento à mão.'),
  ('fin.transfer_written', array['person'], 'Escreveu uma transferência entre contas do escritório.'),
  ('fin.entry_cancelled', array['person'], 'Cancelou um lançamento com o motivo.'),
  ('fin.money_apart_set', array['person'], 'Disse que o dinheiro de um cliente foi separado, ou desfez.')
on conflict (action) do update set actor_types = excluded.actor_types, description = excluded.description;

-- finance: the books' numbers (rule 4). max_years_back how far back the books' first day goes; exports_daily how many
-- exports a person takes a day (FI-012); keep_years how many years after a movement the books keep who and what it was
-- of (FI-013, D10); statement_late_days how many days without a statement make an account's late (FI-078).
insert into ref.settings (key, value) values
  ('finance', '{"max_years_back": 5, "exports_daily": 20, "keep_years": 6, "statement_late_days": 10}'::jsonb)
on conflict (key) do nothing;
