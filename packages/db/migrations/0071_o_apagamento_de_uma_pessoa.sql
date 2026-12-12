-- 0071 · o apagamento de uma pessoa · onejur · 2026-12-12
-- Tabelas, colunas, índices e dados. Função, procedimento, gatilho e política vão nos arquivos que se reaplicam
-- (packages/db/README.md).

-- The erasure of a person's data at their request (parity CA-098; D10, the mechanism accepted on 2026-12-10, the
-- periods with the lawyers before F9): what was erased, by whom and when, with counts only, never the data. A
-- restored copy does them again before anything is read (docs/PLANO.md 4.8, with F9).
create table ops.erasures (
  id bigint generated always as identity primary key,
  org_id uuid not null references core.firms (id) on delete cascade,
  subject_type text not null,
  subject_id text not null,
  done_by uuid references core.profiles (id) on delete set null,
  done_at timestamptz not null default now(),
  counts jsonb not null default '{}'::jsonb,
  constraint erasures_subject check (subject_type in ('person')),
  constraint erasures_counts check (jsonb_typeof(counts) = 'object')
);
create index erasures_org on ops.erasures (org_id, done_at desc);
create index erasures_done_by on ops.erasures (done_by);

-- A person whose data was erased keeps only the name and the CPF, which the firm's obligations ask for.
alter table core.people add column erased_at timestamptz;
alter table core.people add column erased_by uuid references core.profiles (id) on delete set null;
create index people_erased_by on core.people (erased_by);

insert into ops.mark_sources (table_name, state, topic, firm_column, reason, test_data) values
  ('ops.erasures', 'exempt', null, null, 'The record of erasures is read on demand by the firm and the operator.', false);
