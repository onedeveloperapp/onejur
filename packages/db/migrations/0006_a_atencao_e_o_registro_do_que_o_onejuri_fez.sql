-- 0006 · a atenção e o registro do que o Onejuri fez · principal · 2026-12-09
-- Tabelas, colunas, índices e dados. Função, procedimento, gatilho e política vão nos arquivos que se reaplicam
-- (packages/db/README.md).

-- What waits for a person, and what Onejuri did (docs/PLANO.md 4.2; E6). Both are stored when they change, written by
-- the command of the domain that owns the fact, in the same transaction; the header's count and the lists of the home
-- read the same rows, so they cannot disagree.

-- The catalog of the kinds of attention: each domain adds its own in its migrations. The words live in the domain's
-- catalog of messages under message_key, never in SQL.
create table ref.attention_kinds (
  kind text primary key,
  grp text not null,
  icon text not null,
  message_key text not null,
  for_functions core.firm_function[],
  needs text[] not null default '{}',
  module_key text,
  constraint attention_kinds_name check (kind ~ '^[a-z]+[.][a-z_]+$'),
  constraint attention_kinds_needs check (needs <@ array['manages', 'books', 'bar']::text[])
);

-- One row per thing that waits for a person. Opened and closed by the command that owns the fact (closing deletes
-- the row; the trail keeps the history). detail carries ids and numbers, never words.
create table ops.attention (
  id bigint generated always as identity primary key,
  org_id uuid not null references core.firms (id) on delete cascade,
  kind text not null references ref.attention_kinds (kind),
  subject_type text not null,
  subject_id text not null,
  case_id uuid,
  for_user uuid references core.profiles (id) on delete cascade,
  for_functions core.firm_function[],
  module_key text,
  since timestamptz not null default now(),
  shows_from timestamptz not null default now(),
  due_at timestamptz,
  late_at timestamptz,
  detail jsonb not null default '{}'::jsonb,
  constraint attention_one_per_subject unique (org_id, kind, subject_type, subject_id)
);
create index attention_org on ops.attention (org_id, shows_from);
create index attention_user on ops.attention (for_user) where for_user is not null;
create index attention_case on ops.attention (case_id) where case_id is not null;

-- The kinds of act Onejuri does by itself, with the minutes a person would have spent (the operator's data).
create table ref.work_kinds (
  kind text primary key,
  minutes numeric(6, 1) not null default 0,
  counts boolean not null default true,
  description text not null,
  constraint work_kinds_name check (kind ~ '^[a-z]+[.][a-z_]+$')
);

-- What Onejuri did, recorded beside the audit event in the command where Onejuri acts. Undoing an act marks it, so the
-- count keeps "only acts that stayed".
create table ops.work_ledger (
  id bigint generated always as identity primary key,
  org_id uuid not null references core.firms (id) on delete cascade,
  kind text not null references ref.work_kinds (kind),
  case_id uuid,
  subject_type text,
  subject_id text,
  assisted boolean not null default false,
  is_test boolean not null default false,
  module_key text,
  at timestamptz not null default now(),
  undone_at timestamptz
);
create index work_ledger_org on ops.work_ledger (org_id, at desc);
create index work_ledger_case on ops.work_ledger (case_id) where case_id is not null;

-- The month's summary, kept by the rollup kind.
create table ops.work_months (
  org_id uuid not null references core.firms (id) on delete cascade,
  month date not null,
  kind text not null references ref.work_kinds (kind),
  acts int not null default 0,
  minutes numeric(10, 1) not null default 0,
  primary key (org_id, month, kind)
);

insert into ops.mark_sources (table_name, state, topic, firm_column, reason) values
  ('ref.attention_kinds', 'reference', null, null, null),
  ('ops.attention', 'marks', 'atencao', 'org_id', null),
  ('ref.work_kinds', 'reference', null, null, null),
  ('ops.work_ledger', 'marks', 'ledger', 'org_id', null),
  ('ops.work_months', 'exempt', null, null, 'Rewritten by the rollup; read on demand.');
