-- 0017 · o console dos escritorios os modulos e o escritorio de teste · onejur · 2026-12-10
-- Tabelas, colunas, índices e dados. Função, procedimento, gatilho e política vão nos arquivos que se reaplicam
-- (packages/db/README.md).



-- The operator's console of firms (docs/PLANO.md 4.2 and 6, F1; parity OP-005, OP-008, OP-010, OP-011; D8, D43, D44).
-- The modules are data (rule 4): a module is a package a firm contracts with its subscription, given by the operator
-- in the firm's dossier (D8, until checkout sells it); one "em breve" is listed and given to no one. What a firm has
-- is core.firm_modules, with who gave it and when, written again with core.firm_entitlements.modules in the
-- operator's one transaction. A firm marked as a test firm keeps the mark once, in core.firm_entitlements
-- (test_since); what was a test stays a test when the mark is taken off.
create table ref.modules (
  key text primary key,
  name text not null,
  state text not null default 'coming_soon',
  position integer not null default 0,
  constraint modules_key check (key ~ '^[a-z][a-z0-9_]{1,30}$'),
  constraint modules_name check (char_length(btrim(name)) between 2 and 60),
  constraint modules_state check (state in ('available', 'coming_soon'))
);

create table core.firm_modules (
  org_id uuid not null references core.firms (id) on delete cascade,
  module_key text not null references ref.modules (key),
  given_by uuid references core.profiles (id) on delete set null,
  given_at timestamptz not null default now(),
  primary key (org_id, module_key)
);

alter table core.firm_entitlements add column test_since timestamptz;

insert into ops.mark_sources (table_name, state, topic, firm_column, reason) values
  ('ref.modules', 'reference', null, null, null),
  ('core.firm_modules', 'marks', 'configuracao', 'org_id', null);
