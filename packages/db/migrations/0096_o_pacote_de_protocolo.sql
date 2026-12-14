-- 0096 · o pacote de protocolo · onejur · 2026-12-14
-- Tabelas, colunas, índices e dados. Função, procedimento, gatilho e política vão nos arquivos que se reaplicam
-- (packages/db/README.md).


-- The filing package and the receipt (docs/PLANO.md F6, pronto 2; parity TB-072, TB-073, TB-078, TB-079, TB-083):
--
--   filing.packages     the package of a lawsuit for its court's system: what the lawyer attaches there, built by the
--                       worker from the issued petition, the claimants' signed powers of attorney and their accepted
--                       documents, under the system's limits; with the fingerprint of the lawsuit it was built for and
--                       what the one rule says holds it (@onejur/rules/protocolo), kept with the rule's version.
--   filing.package_items one file of a package, in order, with its name and the part of a source it is.
--   filing.submissions  one sending of a package to a court (the channel, the test court, OneJur's browser or the
--                       extension): reserved, then sending, then what came of it; an unknown answer is never sent again.
--   filing.receipts     the court's receipt: the number, the day and, when there is one, its file.
create schema if not exists filing;

create table filing.packages (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references core.firms (id) on delete cascade,
  lawsuit_id uuid not null,
  case_id uuid not null,
  system text,
  status text not null default 'building',
  built_for text,
  holds text[] not null default '{}',
  hold_rule text,
  problems jsonb not null default '[]'::jsonb,
  failure text,
  requested_by uuid references core.profiles (id) on delete set null,
  requested_alone boolean not null default false,
  built_at timestamptz,
  cancelled_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, org_id),
  foreign key (lawsuit_id, org_id) references lawsuits.lawsuits (id, org_id) on delete cascade,
  foreign key (case_id, org_id) references cases.cases (id, org_id) on delete cascade,
  constraint packages_status check (status in ('building', 'built', 'failed', 'cancelled')),
  constraint packages_system check (system is null or system in ('projudi', 'eproc', 'pje', 'esaj', 'outro')),
  constraint packages_failure check ((status = 'failed') = (failure is not null)
    and (failure is null or failure ~ '^[a-z_]{2,40}$')),
  constraint packages_problems check (jsonb_typeof(problems) = 'array')
);
-- One package in force per lawsuit: a cancelled one stays as history.
create unique index packages_lawsuit on filing.packages (lawsuit_id) where status <> 'cancelled';
create index packages_case on filing.packages (case_id, org_id);
create index packages_org on filing.packages (org_id, status);
create index packages_requested_by on filing.packages (requested_by);

create table filing.package_items (
  package_id uuid not null,
  org_id uuid not null,
  position smallint not null,
  kind text not null,
  label text not null,
  name text not null,
  source_key text not null,
  part smallint not null default 1,
  parts smallint not null default 1,
  file_id uuid,
  bytes bigint not null default 0,
  primary key (package_id, position),
  foreign key (package_id, org_id) references filing.packages (id, org_id) on delete cascade,
  foreign key (file_id, org_id) references docs.files (id, org_id) on delete set null (file_id),
  constraint package_items_name check (char_length(name) between 5 and 120),
  constraint package_items_parts check (part between 1 and parts)
);
create index package_items_org on filing.package_items (org_id);
create index package_items_file on filing.package_items (file_id, org_id);

create table filing.submissions (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references core.firms (id) on delete cascade,
  package_id uuid not null,
  lawsuit_id uuid not null,
  channel text not null,
  state text not null default 'reserved',
  attempts int not null default 0,
  number text,
  failure text,
  answer jsonb,
  sending_at timestamptz,
  ended_at timestamptz,
  created_by uuid references core.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, org_id),
  foreign key (package_id, org_id) references filing.packages (id, org_id) on delete cascade,
  foreign key (lawsuit_id, org_id) references lawsuits.lawsuits (id, org_id) on delete cascade,
  constraint submissions_channel check (channel in ('mni', 'test_court', 'browser', 'extension')),
  constraint submissions_state check (state in ('reserved', 'sending', 'unknown', 'filed', 'refused', 'failed',
    'unavailable', 'released')),
  constraint submissions_number check (number is null or number ~ '^[0-9]{20}$'),
  constraint submissions_failure check (failure is null or failure ~ '^[a-z_]{2,40}$')
);
-- One live sending per package: never twice (a released, refused, failed or unavailable one may be tried again).
create unique index submissions_live on filing.submissions (package_id)
  where state in ('reserved', 'sending', 'unknown', 'filed');
create index submissions_lawsuit on filing.submissions (lawsuit_id, org_id);
create index submissions_org on filing.submissions (org_id, state);
create index submissions_created_by on filing.submissions (created_by);

create table filing.receipts (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references core.firms (id) on delete cascade,
  lawsuit_id uuid not null,
  package_id uuid,
  submission_id uuid,
  number text not null,
  filed_on date not null,
  file_id uuid,
  before_platform boolean not null default false,
  recorded_by uuid references core.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  unique (id, org_id),
  unique (lawsuit_id),
  foreign key (lawsuit_id, org_id) references lawsuits.lawsuits (id, org_id) on delete cascade,
  foreign key (package_id, org_id) references filing.packages (id, org_id) on delete set null (package_id),
  foreign key (submission_id, org_id) references filing.submissions (id, org_id) on delete set null (submission_id),
  foreign key (file_id, org_id) references docs.files (id, org_id) on delete set null (file_id),
  constraint receipts_number check (number ~ '^[0-9]{20}$')
);
create index receipts_org on filing.receipts (org_id);
create index receipts_package on filing.receipts (package_id, org_id);
create index receipts_submission on filing.receipts (submission_id, org_id);
create index receipts_file on filing.receipts (file_id, org_id);
create index receipts_recorded_by on filing.receipts (recorded_by);

insert into ref.work_kinds (kind, minutes, description) values
  ('filing.package_built', 15, 'Montou o pacote de protocolo de um processo pelo sistema do tribunal.'),
  ('filing.package_asked', 1, 'Pediu o pacote de protocolo quando a petição saiu.');

insert into ops.mark_sources (table_name, state, topic, firm_column, case_column, case_topic, reason, test_data) values
  ('filing.packages', 'marks', 'protocolo', 'org_id', 'case_id', 'protocolo', null, true),
  ('filing.package_items', 'exempt', null, 'org_id', null, null, 'Read with its package, which marks the case.', true),
  ('filing.submissions', 'marks', 'protocolo', 'org_id', null, null, null, true),
  ('filing.receipts', 'marks', 'protocolo', 'org_id', null, null, null, true);
