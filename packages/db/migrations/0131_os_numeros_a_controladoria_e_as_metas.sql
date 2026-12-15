-- 0131 · os numeros a controladoria e as metas · onejur · 2026-12-15
-- Tabelas, colunas, índices e dados. Função, procedimento, gatilho e política vão nos arquivos que se reaplicam
-- (packages/db/README.md).

-- The firm's numbers, the control of its cases, the closing goals and the weekly summary (docs/PLANO.md F11; parity
-- TR-051, TR-052, TR-054 to TR-056, TR-080; CA-012). The numbers and the control keep no table of their own: they read
-- the lawsuits, the facts of what each court decided, the state each case's rule stored and the books, grouped on the
-- server. What is kept:
--
--   work.closing_goals    a goal of closings for a period (days of Brasília, both included), of every case of the firm
--                         or of one of its areas and, in an area, one kind of case; how many closings it asks; archived
--                         with its reason and brought back, never deleted. General first: no module's dimension (the
--                         kind of problem, the partner agency) until F13.
--   cases.closings        when each case closed (fechamento-v1, packages/rules): the first paper its client signed and
--                         the moment every essential document of it was accepted, the later of the two, with the
--                         rule's version and the revision of the case's facts it was computed from. Written by the
--                         worker (work.closing); a case closes once, so a row with its day is never written over.
--   core.person_settings  gains whether the person's weekly summary goes (TR-080), on until they stop it, in the
--                         settings or in one click from the e-mail itself.
--
-- The weekly summary is reserved once per person and week in ops.outbound_notices (kind work.weekly_digest, the person
-- as subject and recipient, the week's Monday as the occurrence); its one-click stop is a row of core.access_links
-- (purpose weekly_digest_stop), kept as the token's hash only.

create table work.closing_goals (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references core.firms (id) on delete cascade,
  starts_on date not null,
  ends_on date not null,
  area_id uuid references core.firm_areas (id) on delete restrict,
  case_type text,
  target integer not null,
  created_by uuid references core.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_by uuid references core.profiles (id) on delete set null,
  updated_at timestamptz not null default now(),
  archived_at timestamptz,
  archived_by uuid references core.profiles (id) on delete set null,
  archive_reason text,
  unique (id, org_id),
  constraint closing_goals_period check (ends_on >= starts_on and ends_on - starts_on <= 366),
  constraint closing_goals_target check (target between 1 and 1000000),
  constraint closing_goals_case_type check (
    case_type is null or (area_id is not null and char_length(btrim(case_type)) between 1 and 80)),
  constraint closing_goals_archive check (
    (archived_at is null and archived_by is null and archive_reason is null)
    or (archived_at is not null and char_length(btrim(archive_reason)) between 3 and 300))
);
create index closing_goals_org on work.closing_goals (org_id, ends_on desc);
create index closing_goals_area on work.closing_goals (area_id);
create index closing_goals_created_by on work.closing_goals (created_by);
create index closing_goals_updated_by on work.closing_goals (updated_by);
create index closing_goals_archived_by on work.closing_goals (archived_by);

create table cases.closings (
  case_id uuid primary key,
  org_id uuid not null,
  signed_at timestamptz,
  papers_at timestamptz,
  closed_at timestamptz,
  closed_on date,
  rule_version text not null,
  computed_rev bigint not null default 0,
  computed_at timestamptz not null default now(),
  foreign key (case_id, org_id) references cases.cases (id, org_id) on delete cascade,
  constraint closings_closed check (
    (closed_at is null) = (closed_on is null)
    and (closed_at is null or (signed_at is not null and papers_at is not null))),
  constraint closings_rule check (rule_version ~ '^[a-z-]+-v[0-9]+$')
);
-- The goals and the summary count a firm's closings by their day.
create index closings_org_day on cases.closings (org_id, closed_on) where closed_on is not null;

alter table core.person_settings add column weekly_digest boolean not null default true;

insert into ops.mark_sources (table_name, state, topic, firm_column, case_column, case_topic, reason, test_data) values
  ('work.closing_goals', 'marks', 'metas', 'org_id', null, null, null, false),
  ('cases.closings', 'marks', 'metas', 'org_id', null, null, null, true);
