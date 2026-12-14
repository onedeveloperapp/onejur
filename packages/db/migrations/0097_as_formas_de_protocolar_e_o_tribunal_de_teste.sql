-- 0097 · as formas de protocolar e o tribunal de teste · onejur · 2026-12-14
-- Tabelas, colunas, índices e dados. Função, procedimento, gatilho e política vão nos arquivos que se reaplicam
-- (packages/db/README.md).


-- The ways to file and the test court (docs/PLANO.md F6, prontos 1 and 3; parity TB-087, TB-089, TB-105, TB-106; the
-- owner of ONE, 2026-11-20: three ways, the lawyer's choice):
--
--   filing.firm_settings  the ways the firm allows its lawyers (OneJur's browser with the lawyer's court login, the
--                         extension in the lawyer's own session, by hand with the guide), with the terms in force.
--   filing.lawyer_ways    each lawyer's way in each court's system they are asked about, within the firm's.
--   filing.batches        the packages of one system a lawyer approved, at aal2, to be filed by their way: only theirs,
--                         only ready ones, each a submission of its own; stopping one lets go what was never sent and
--                         keeps what was or may have been.
--   filing.submissions    gains the batch it is of.
--   test.court_lawsuits   the test court's own record of what it did to a lawsuit of a test firm (its steps), never a
--                         real court's, reached only by the test court's link (core.access_links, purpose test_court).
create schema if not exists test;

create table filing.firm_settings (
  org_id uuid primary key references core.firms (id) on delete cascade,
  ways text[] not null default array['browser', 'extension', 'hand'],
  terms_version int,
  decided_by uuid references core.profiles (id) on delete set null,
  decided_at timestamptz not null default now(),
  constraint firm_settings_ways check (cardinality(ways) between 1 and 3
    and ways <@ array['browser', 'extension', 'hand']::text[] and 'hand' = any (ways))
);
create index firm_settings_decided_by on filing.firm_settings (decided_by);

create table filing.lawyer_ways (
  user_id uuid not null references core.profiles (id) on delete cascade,
  org_id uuid not null references core.firms (id) on delete cascade,
  system_key text not null,
  way text not null,
  terms_version int,
  chosen_at timestamptz not null default now(),
  primary key (user_id, org_id, system_key),
  constraint lawyer_ways_key check (system_key ~ '^[A-Z0-9]{2,8}:[a-z]{3,8}$'),
  constraint lawyer_ways_way check (way in ('browser', 'extension', 'hand'))
);
create index lawyer_ways_org on filing.lawyer_ways (org_id);

create table filing.batches (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references core.firms (id) on delete cascade,
  user_id uuid not null references core.profiles (id) on delete cascade,
  system_key text not null,
  way text not null,
  status text not null default 'approved',
  turn text,
  stopped_reason text,
  approved_at timestamptz not null default now(),
  ended_at timestamptz,
  unique (id, org_id),
  constraint batches_way check (way in ('browser', 'extension', 'test_court')),
  constraint batches_status check (status in ('approved', 'running', 'waiting', 'done', 'stopped')),
  constraint batches_turn check (turn is null or turn in ('lawyer', 'court', 'platform')),
  constraint batches_reason check (stopped_reason is null or stopped_reason ~ '^[a-z_]{2,40}$')
);
create index batches_org on filing.batches (org_id, status);
create index batches_user on filing.batches (user_id);

alter table filing.submissions add column batch_id uuid,
  add constraint submissions_batch foreign key (batch_id, org_id) references filing.batches (id, org_id)
    on delete set null (batch_id);
create index submissions_batch on filing.submissions (batch_id, org_id);

create table test.court_lawsuits (
  lawsuit_id uuid primary key,
  org_id uuid not null references core.firms (id) on delete cascade,
  done text[] not null default '{}',
  hearing_at timestamptz,
  updated_at timestamptz not null default now(),
  foreign key (lawsuit_id, org_id) references lawsuits.lawsuits (id, org_id) on delete cascade,
  constraint court_lawsuits_done check (done <@ array['distribuicao', 'audiencia', 'audiencia_realizada', 'manifestacao',
    'sentenca', 'sentenca_parcial', 'sentenca_improcedente', 'acordo', 'recurso_re', 'transito', 'alvara',
    'arquivamento']::text[])
);
create index court_lawsuits_org on test.court_lawsuits (org_id);

insert into ref.work_kinds (kind, minutes, description) values
  ('filing.submission_filed', 10, 'Protocolou um processo e guardou o recibo do tribunal.');

insert into ops.mark_sources (table_name, state, topic, firm_column, case_column, case_topic, reason, test_data) values
  ('filing.firm_settings', 'marks', 'configuracao', 'org_id', null, null, null, false),
  ('filing.lawyer_ways', 'marks', 'configuracao', 'org_id', null, null, null, false),
  ('filing.batches', 'marks', 'protocolo', 'org_id', null, null, null, true),
  ('test.court_lawsuits', 'exempt', null, 'org_id', null, null, 'The test court''s own record, read by its page.', true);
