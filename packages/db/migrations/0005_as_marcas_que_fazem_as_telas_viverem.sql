-- 0005 · as marcas que fazem as telas viverem · principal · 2026-12-09
-- Tabelas, colunas, índices e dados. Função, procedimento, gatilho e política vão nos arquivos que se reaplicam
-- (packages/db/README.md).

-- The marks (docs/PLANO.md 4.2 and 4.4; E8): a revision per firm and topic, and per case and topic, that a screen
-- watches to re-read only the part whose mark moved. Every table is in one of three states: it moves a mark, it is
-- reference data (it moves the platform's revision), or it is exempt, with the reason. A catalog test fails on a table
-- in none. Generated statement triggers write the distinct firm, case and topic of each statement into the log; the
-- fold adds the log into the counters. A revision read is the counter plus the log not folded yet: it never goes back.

create table ops.mark_sources (
  table_name text primary key,
  state text not null,
  topic text,
  firm_column text,
  case_column text,
  case_topic text,
  reason text,
  constraint mark_sources_state check (state in ('marks', 'reference', 'exempt')),
  constraint mark_sources_marks check (state <> 'marks' or (topic is not null and firm_column is not null)),
  constraint mark_sources_case check ((case_column is null) = (case_topic is null)),
  constraint mark_sources_exempt check (state <> 'exempt' or reason is not null),
  constraint mark_sources_name check (table_name ~ '^[a-z_]+[.][a-z_]+$')
);

create table ops.mark_log (
  id bigint generated always as identity primary key,
  org_id uuid not null,
  case_id uuid,
  topic text not null,
  case_topic text,
  at timestamptz not null default now()
);
create index mark_log_org on ops.mark_log (org_id);
create index mark_log_case on ops.mark_log (case_id) where case_id is not null;

-- A firm with log rows not folded yet. Only the transaction that turns a firm from clean to dirty sends NOTIFY, so an
-- ordinary commit sends none.
create table ops.dirty_firms (
  org_id uuid primary key,
  since timestamptz not null default now()
);

create table ops.firm_marks (
  org_id uuid not null references core.firms (id) on delete cascade,
  topic text not null,
  rev bigint not null default 0,
  primary key (org_id, topic)
);

create table ops.case_marks (
  case_id uuid not null,
  org_id uuid not null references core.firms (id) on delete cascade,
  topic text not null,
  rev bigint not null default 0,
  primary key (case_id, topic)
);
create index case_marks_org on ops.case_marks (org_id);

-- The revision of the reference data: the key of every instance's cache of it (docs/PLANO.md 4.3).
create table ops.platform_rev (
  only_row boolean primary key default true,
  rev bigint not null default 0,
  constraint platform_rev_one check (only_row)
);
insert into ops.platform_rev default values;

-- Each stored instant that changes a screen with time alone (a conversation's window closing, a deadline due).
create table ops.time_sources (
  table_name text not null,
  column_name text not null,
  topic text not null,
  primary key (table_name, column_name)
);

-- The tables that exist so far, each in its state.
insert into ops.mark_sources (table_name, state, topic, firm_column, reason) values
  ('core.firms', 'marks', 'configuracao', 'id', null),
  ('core.memberships', 'marks', 'equipe', 'org_id', null),
  ('core.profiles', 'exempt', null, null, 'A profile has no firm on its row; F1 makes the team''s mark move when a person''s profile changes.'),
  ('ref.audit_actions', 'reference', null, null, null),
  ('ref.settings', 'reference', null, null, null),
  ('ops.lanes', 'reference', null, null, null),
  ('ops.sources', 'reference', null, null, null),
  ('ops.job_kinds', 'reference', null, null, null),
  ('ops.schedules', 'exempt', null, null, 'The tick rewrites it every run; the operator reads it on demand.'),
  ('ops.audit_events', 'exempt', null, null, 'The trail is read on demand, never on a live screen.'),
  ('ops.jobs', 'exempt', null, null, 'The queue is the worker''s; a screen follows the domain''s own row.'),
  ('ops.job_runs', 'exempt', null, null, 'A record of executions, read on demand.'),
  ('ops.worker_beats', 'exempt', null, null, 'Read through private.worker_late() by live.my_marks().'),
  ('ops.environment', 'exempt', null, null, 'The migrator''s own.'),
  ('ops.schema_migrations', 'exempt', null, null, 'The migrator''s own.'),
  ('ops.repeatable_objects', 'exempt', null, null, 'The migrator''s own.'),
  ('ops.mark_sources', 'exempt', null, null, 'The marks'' own declaration.'),
  ('ops.mark_log', 'exempt', null, null, 'The marks themselves.'),
  ('ops.dirty_firms', 'exempt', null, null, 'The marks themselves.'),
  ('ops.firm_marks', 'exempt', null, null, 'The marks themselves.'),
  ('ops.case_marks', 'exempt', null, null, 'The marks themselves.'),
  ('ops.platform_rev', 'exempt', null, null, 'The marks themselves.'),
  ('ops.time_sources', 'exempt', null, null, 'The marks'' own declaration.');
