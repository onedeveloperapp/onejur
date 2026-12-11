-- 0042 · a fila no console e a guarda dos dados · onejur · 2026-12-11
-- Tabelas, colunas, índices e dados. Função, procedimento, gatilho e política vão nos arquivos que se reaplicam
-- (packages/db/README.md).

-- What OneJur keeps and for how long, in one place (parity OP-042, OP-A19; docs/PLANO.md 9.10 item 10.19): a class of
-- data per row (its rows in seeds/ops/retention_policies.sql), with the domain that owns it, the term, what happens
-- when it ends, the legal basis and the job that applies it. No term means it is kept until one is set (the trail
-- waits for D10). A term may live in a setting of the platform instead (the AI's answers, ai_output_days).
--   drop_month  a partitioned table's month leaves whole (ops.partitions, ref.partitions.retention_class)
--   delete      the rows leave (ops.retention, by the class's eraser)
--   clear       the rows stay and lose what they held (ai.output_retention)
create table ops.retention_policies (
  class text primary key,
  domain text not null,
  name text not null,
  keep interval,
  setting text,
  action text not null,
  basis text not null,
  applied_by text not null,
  eraser regprocedure,
  constraint retention_policies_class check (class ~ '^[a-z][a-z_]{1,39}$'),
  constraint retention_policies_action check (action in ('drop_month', 'delete', 'clear')),
  constraint retention_policies_one_term check (keep is null or setting is null),
  constraint retention_policies_keep check (keep is null or keep >= interval '1 day'),
  constraint retention_policies_eraser check ((applied_by = 'ops.retention') = (eraser is not null))
);

-- Each time a class was swept: what was older than which instant, and how much left (months for a partitioned table).
create table ops.retention_runs (
  id bigint generated always as identity primary key,
  class text not null references ops.retention_policies (class) on delete cascade,
  before timestamptz not null,
  erased int not null,
  at timestamptz not null default now(),
  constraint retention_runs_erased check (erased >= 0)
);
create index retention_runs_class on ops.retention_runs (class, at desc);

-- The partitioned tables' terms move to the policies: a table only says which class it is of.
alter table ref.partitions drop column keep;
alter table ref.partitions add column retention_class text;

-- A job that died waits for the operator in the console; done later by another run, its row leaves with that run.
create index jobs_dead on ops.jobs (kind, key) where state = 'dead';

-- What the daily sweep looks for, past its term.
create index notifications_created on msg.notifications (created_at);
create index document_reads_finished on ai.document_reads (finished_at) where finished_at is not null;

insert into ops.mark_sources (table_name, state, topic, firm_column, reason) values
  ('ops.retention_policies', 'exempt', null, null, 'The operator''s, read on demand.'),
  ('ops.retention_runs', 'exempt', null, null, 'The operator''s, read on demand.');
