-- 0111 · o raio-x pela oab · onejur · 2026-12-14
-- Tabelas, colunas, índices e dados. Função, procedimento, gatilho e política vão nos arquivos que se reaplicam
-- (packages/db/README.md).


-- The X-ray of an OAB registration (parity TB-035; the migration by the OAB, M6, 2026-11-11): what the DJEN published
-- of a registration in a few days, in numbers only (communications, lawsuits by court, kind, month, class), asked by the
-- operator in the courts' console and read by the worker, the one place the DJEN is read from; the counts kept a day
-- for the console to show them, never a text nor a party.
--   ops.djen_xrays  each X-ray asked, its counts and when.
create table ops.djen_xrays (
  id uuid primary key default gen_random_uuid(),
  uf text not null,
  number text not null,
  days int not null,
  state text not null default 'asked',
  counts jsonb,
  failure text,
  asked_by uuid references core.profiles (id) on delete set null,
  asked_at timestamptz not null default now(),
  read_at timestamptz,
  constraint djen_xrays_oab check (uf ~ '^[A-Z]{2}$' and number ~ '^[1-9][0-9]{0,6}[A-Z]?$'),
  constraint djen_xrays_days check (days between 1 and 30),
  constraint djen_xrays_state check (state in ('asked', 'read', 'failed')),
  constraint djen_xrays_failure check (failure is null or failure ~ '^[a-z_]{2,40}$')
);
create index djen_xrays_asked_by on ops.djen_xrays (asked_by);

insert into ops.mark_sources (table_name, state, topic, firm_column, case_column, case_topic, reason, test_data) values
  ('ops.djen_xrays', 'exempt', null, null, null, null, 'The operator''s X-rays, counts only, kept a day.', false);
