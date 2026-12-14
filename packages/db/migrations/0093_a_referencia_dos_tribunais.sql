-- 0093 · a referencia dos tribunais · onejur · 2026-12-14
-- Tabelas, colunas, índices e dados. Função, procedimento, gatilho e política vão nos arquivos que se reaplicam
-- (packages/db/README.md).


-- The courts' reference (docs/PLANO.md F6; parity TB-002 to TB-010, TB-013, TB-014): platform data only the operator
-- writes, read by every firm through the functions that need it. Seeded from the platform rows of the old system
-- (seeds/ref/tribunais_referencia.sql), each row with where it was read and whether a person confirmed it.
--
--   ref.court_systems       which system takes the new lawsuits of a court by kind, with its file limits, the type it
--                           gives each file and whether it takes a file already signed (TB-002).
--   ref.court_units         the courts' units of each comarca, by kind, and whether the petition addresses the comarca
--                           (distribution by lot) or one unit (TB-004).
--   ref.forum_areas         where a court divides a comarca by districts, the forum of each district (TB-005).
--   ref.calendar_years      the court's calendar of a year, with where it was read (TB-006).
--   ref.calendar_days       the days of that calendar with no business, suspended terms or partial business (TB-006).
--   ref.deadline_acts       the acts a term is usually set for, with the law's days and how they count (TB-007).
--   ref.oral_argument_rules until when a lawyer registers for oral argument, by court, body and session (TB-008).
--   ref.machine_channels    a court's machine channel (MNI), its address and codes; never a credential (TB-009).
--   ref.screen_systems      the systems on whose screen OneJur files, with the ways turned on there and the note of the
--                           court's written rule read before (TB-010).
--   ref.psc_providers       the cloud signature providers of the ITI's list and how each diverges from DOC-ICP-17.01
--                           (TB-013).
--   ref.cnj_codes           the codes of the CNJ's unified tables a filing names (TB-014).
create table ref.court_systems (
  court text not null references ref.courts (acronym),
  kind text not null,
  system text not null,
  host text,
  max_file_bytes bigint,
  max_petition_bytes bigint,
  file_types jsonb not null default '{}'::jsonb,
  signed_files text,
  confirmed boolean not null default false,
  source text,
  sampled_on date,
  sample_count int,
  sample_total int,
  since date,
  notes text,
  updated_by uuid references core.profiles (id) on delete set null,
  updated_at timestamptz not null default now(),
  primary key (court, kind),
  constraint court_systems_kind check (kind in ('juizado', 'comum')),
  constraint court_systems_system check (system in ('projudi', 'eproc', 'pje', 'esaj', 'outro')),
  constraint court_systems_host check (host is null or host ~ '^[a-z0-9.-]{3,120}$'),
  constraint court_systems_bytes check (coalesce(max_file_bytes, 1) > 0 and coalesce(max_petition_bytes, 1) > 0),
  constraint court_systems_types check (jsonb_typeof(file_types) = 'object'),
  constraint court_systems_signed check (signed_files is null or signed_files in ('p7s')),
  constraint court_systems_texts check (coalesce(char_length(source), 0) <= 600 and coalesce(char_length(notes), 0) <= 1000)
);

create table ref.court_units (
  id uuid primary key default gen_random_uuid(),
  court text not null references ref.courts (acronym),
  comarca text not null,
  kind text not null,
  name text not null,
  scope text not null default 'comarca',
  source_url text,
  read_on date,
  confirmed boolean not null default false,
  prior_complaint boolean,
  profile_note text,
  profile_sources text[] not null default '{}',
  profile_at timestamptz,
  profile_by uuid references core.profiles (id) on delete set null,
  updated_at timestamptz not null default now(),
  unique (court, comarca, kind, name),
  constraint court_units_kind check (kind in ('juizado', 'comum')),
  constraint court_units_scope check (scope in ('comarca', 'unidade')),
  constraint court_units_texts check (char_length(btrim(comarca)) between 2 and 80 and char_length(btrim(name)) between 3 and 200
    and coalesce(char_length(profile_note), 0) <= 1000)
);
create index court_units_comarca on ref.court_units (court, comarca, kind);

create table ref.forum_areas (
  court text not null references ref.courts (acronym),
  comarca text not null,
  kind text not null,
  district text not null,
  forum text not null,
  source_url text,
  read_on date,
  confirmed boolean not null default false,
  primary key (court, comarca, kind, district),
  constraint forum_areas_kind check (kind in ('juizado', 'comum')),
  constraint forum_areas_texts check (char_length(btrim(district)) between 2 and 80 and char_length(btrim(forum)) between 2 and 120)
);

create table ref.calendar_years (
  court text not null references ref.courts (acronym),
  year int not null,
  all_comarcas boolean not null default false,
  comarcas text[] not null default '{}',
  checked_on date,
  source_url text,
  source_title text,
  note text,
  updated_by uuid references core.profiles (id) on delete set null,
  updated_at timestamptz not null default now(),
  primary key (court, year),
  constraint calendar_years_year check (year between 2019 and 2100),
  constraint calendar_years_texts check (coalesce(char_length(source_title), 0) <= 300 and coalesce(char_length(note), 0) <= 1000)
);

create table ref.calendar_days (
  id uuid primary key default gen_random_uuid(),
  court text not null references ref.courts (acronym),
  day date not null,
  kind text not null,
  label text not null,
  systems text[] not null default '{}',
  comarcas text[] not null default '{}',
  proceeding_kinds text[] not null default '{}',
  source_url text,
  updated_by uuid references core.profiles (id) on delete set null,
  updated_at timestamptz not null default now(),
  unique (court, day, kind, label),
  constraint calendar_days_kind check (kind in ('closed', 'partial', 'suspended')),
  constraint calendar_days_kinds check (proceeding_kinds <@ array['juizado', 'comum']::text[]),
  constraint calendar_days_label check (char_length(btrim(label)) between 2 and 120)
);
create index calendar_days_court on ref.calendar_days (court, day);

create table ref.deadline_acts (
  slug text primary key,
  name text not null,
  days int not null,
  counting text not null default 'business',
  proceeding_kinds text[] not null default '{}',
  basis text not null,
  position int not null default 100,
  active boolean not null default true,
  updated_by uuid references core.profiles (id) on delete set null,
  updated_at timestamptz not null default now(),
  constraint deadline_acts_slug check (slug ~ '^[a-z][a-z0-9_]{1,59}$'),
  constraint deadline_acts_name check (name = btrim(name) and char_length(name) between 2 and 120),
  constraint deadline_acts_days check (days between 1 and 365),
  constraint deadline_acts_counting check (counting in ('business', 'calendar')),
  constraint deadline_acts_kinds check (proceeding_kinds <@ array['juizado', 'comum']::text[]),
  constraint deadline_acts_basis check (basis = btrim(basis) and char_length(basis) between 2 and 200)
);

create table ref.oral_argument_rules (
  court text not null references ref.courts (acronym),
  body text not null,
  session_kind text not null,
  until_kind text not null,
  until_anchor text,
  until_days int,
  until_hour time,
  until_hours int,
  until_counting text,
  basis text not null,
  updated_by uuid references core.profiles (id) on delete set null,
  updated_at timestamptz not null default now(),
  primary key (court, body, session_kind),
  constraint oral_argument_rules_kind check (until_kind in ('previous_business_day', 'session_start', 'hours_before',
    'days_after_publication')),
  constraint oral_argument_rules_counting check (until_counting is null or until_counting in ('business', 'calendar')),
  constraint oral_argument_rules_numbers check (coalesce(until_days, 0) between 0 and 60 and coalesce(until_hours, 0) between 0 and 240),
  constraint oral_argument_rules_basis check (char_length(btrim(basis)) between 4 and 400)
);

create table ref.machine_channels (
  court text not null references ref.courts (acronym),
  system text not null,
  channel text not null default 'mni',
  endpoint text,
  version text,
  enabled boolean not null default false,
  confirmed boolean not null default false,
  fixed_ip boolean not null default false,
  codes jsonb not null default '{}'::jsonb,
  note text,
  updated_by uuid references core.profiles (id) on delete set null,
  updated_at timestamptz not null default now(),
  primary key (court, system, channel),
  constraint machine_channels_channel check (channel in ('mni')),
  constraint machine_channels_endpoint check (endpoint is null or endpoint ~ '^https://'),
  constraint machine_channels_codes check (jsonb_typeof(codes) = 'object'),
  constraint machine_channels_note check (coalesce(char_length(note), 0) <= 1000)
);

create table ref.screen_systems (
  key text primary key,
  court text not null references ref.courts (acronym),
  system text not null,
  name text not null,
  host text not null,
  login_kind text not null,
  ways text[] not null default '{}',
  start_path text,
  entry_path text,
  asks_contact boolean not null default false,
  rule_note text,
  rule_read_on date,
  updated_by uuid references core.profiles (id) on delete set null,
  updated_at timestamptz not null default now(),
  unique (court, system),
  constraint screen_systems_key check (key ~ '^[a-z]+-[a-z]{4,5}$'),
  constraint screen_systems_system check (system in ('projudi', 'eproc', 'pje', 'esaj', 'outro')),
  constraint screen_systems_host check (host ~ '^[a-z0-9.-]{3,120}$'),
  constraint screen_systems_login check (login_kind in ('password_app', 'password_email', 'certificate')),
  constraint screen_systems_ways check (ways <@ array['browser', 'extension']::text[]),
  -- A system whose login asks the certificate never offers OneJur's browser (parity TB-A10).
  constraint screen_systems_certificate check (login_kind <> 'certificate' or not ('browser' = any (ways))),
  -- No way is turned on before the court's written rules were read (the owner of ONE, 2026-10-15).
  constraint screen_systems_rule check (cardinality(ways) = 0 or (rule_note is not null and rule_read_on is not null)),
  constraint screen_systems_paths check (coalesce(start_path, '/') ~ '^/' and coalesce(entry_path, '/') ~ '^/')
);

create table ref.psc_providers (
  slug text primary key,
  name text not null,
  base_url text not null,
  hash_encoding text not null default 'base64',
  token_body text not null default 'form',
  max_hashes int not null default 1,
  active boolean not null default true,
  source text,
  read_on date,
  confirmed_at timestamptz,
  updated_by uuid references core.profiles (id) on delete set null,
  updated_at timestamptz not null default now(),
  constraint psc_providers_slug check (slug ~ '^[a-z][a-z0-9]{1,30}$'),
  constraint psc_providers_url check (base_url ~ '^https://'),
  constraint psc_providers_hash check (hash_encoding in ('hex', 'base64')),
  constraint psc_providers_token check (token_body in ('json', 'form')),
  constraint psc_providers_max check (max_hashes between 1 and 100)
);

create table ref.cnj_codes (
  kind text not null,
  code int not null,
  name text not null,
  use_key text,
  module_key text,
  primary key (kind, code),
  constraint cnj_codes_kind check (kind in ('class', 'subject')),
  constraint cnj_codes_name check (char_length(btrim(name)) between 2 and 160),
  constraint cnj_codes_use check (use_key is null or use_key ~ '^[a-z][a-z0-9_]{1,40}$')
);
create unique index cnj_codes_use on ref.cnj_codes (kind, use_key) where use_key is not null;

insert into ops.mark_sources (table_name, state, topic, firm_column, case_column, case_topic, reason, test_data) values
  ('ref.court_systems', 'reference', null, null, null, null, null, false),
  ('ref.court_units', 'reference', null, null, null, null, null, false),
  ('ref.forum_areas', 'reference', null, null, null, null, null, false),
  ('ref.calendar_years', 'reference', null, null, null, null, null, false),
  ('ref.calendar_days', 'reference', null, null, null, null, null, false),
  ('ref.deadline_acts', 'reference', null, null, null, null, null, false),
  ('ref.oral_argument_rules', 'reference', null, null, null, null, null, false),
  ('ref.machine_channels', 'reference', null, null, null, null, null, false),
  ('ref.screen_systems', 'reference', null, null, null, null, null, false),
  ('ref.psc_providers', 'reference', null, null, null, null, null, false),
  ('ref.cnj_codes', 'reference', null, null, null, null, null, false);
