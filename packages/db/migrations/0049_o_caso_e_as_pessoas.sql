-- 0049 · o caso e as pessoas · onejur · 2026-12-11
-- Tabelas, colunas, índices e dados. Função, procedimento, gatilho e política vão nos arquivos que se reaplicam
-- (packages/db/README.md).



-- The case, the center of the product, and the people of a firm (docs/PLANO.md F3 and 4.2; parity CA-001, CA-002,
-- CA-007, CA-009, CA-015 to CA-018, CA-027). A case holds only its core: what a module adds lives in the module's own
-- tables (pax.case_facts, F13), so `module` has no default and a case of the firm's own area has none. Each child
-- points to its parent with the firm in the key, so it can never point to another firm's.
--
--   core.people       the people a firm serves (clients, the people of its cases), one per CPF in a firm; what OneJur
--                     read of a document is marked per field (`read`), until somebody writes over it.
--   cases.cases       a case: its number in the firm, its area (and the module or the area's script version it follows),
--                     where it came from, its stage and since when, who answers for it and the firm's note.
--   cases.parties     who a case is for (the claimants) and who answers for a minor of it.
--   cases.case_state  what the rule of the case (caso-v1, packages/rules) decided last: with whom the case is, why, at
--                     which step and since when, the lines of its top, written by the worker only.
create schema if not exists cases;

create table core.people (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references core.firms (id) on delete cascade,
  full_name text not null,
  cpf text,
  birth_date date,
  nationality text,
  marital_status text,
  profession text,
  email text,
  phone text,
  postal_code text,
  street text,
  address_number text,
  complement text,
  district text,
  city text,
  uf text,
  read jsonb not null default '{}'::jsonb,
  created_by uuid references core.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, org_id),
  constraint people_name check (char_length(full_name) between 3 and 160),
  constraint people_cpf check (cpf is null or cpf ~ '^[0-9]{11}$'),
  constraint people_phone check (phone is null or phone ~ '^[0-9]{10,13}$'),
  constraint people_postal check (postal_code is null or postal_code ~ '^[0-9]{8}$'),
  constraint people_uf check (uf is null or uf ~ '^[A-Z]{2}$'),
  constraint people_email check (email is null or (char_length(email) <= 160 and email like '%_@_%')),
  constraint people_texts check (
    coalesce(char_length(nationality), 0) <= 60 and coalesce(char_length(marital_status), 0) <= 40
    and coalesce(char_length(profession), 0) <= 120 and coalesce(char_length(street), 0) <= 160
    and coalesce(char_length(address_number), 0) <= 20 and coalesce(char_length(complement), 0) <= 120
    and coalesce(char_length(district), 0) <= 120 and coalesce(char_length(city), 0) <= 120),
  constraint people_read check (jsonb_typeof(read) = 'object')
);
create unique index people_cpf_in_firm on core.people (org_id, cpf) where cpf is not null;
create index people_org on core.people (org_id, full_name);
create index people_created_by on core.people (created_by);

create table cases.cases (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references core.firms (id) on delete cascade,
  number integer not null,
  area_id uuid references core.firm_areas (id) on delete set null,
  module_key text references ref.modules (key),
  module_version_id uuid references ref.module_versions (id),
  area_script_id uuid references core.area_scripts (id) on delete set null,
  case_type text,
  origin text not null,
  stage text not null default 'documents',
  stage_since timestamptz not null default now(),
  responsible_id uuid references core.profiles (id) on delete set null,
  note text,
  is_test boolean not null default false,
  opened_by uuid references core.profiles (id) on delete set null,
  opened_at timestamptz not null default now(),
  close_reason text,
  closed_by_one boolean not null default false,
  close_acked_by uuid references core.profiles (id) on delete set null,
  close_acked_at timestamptz,
  updated_at timestamptz not null default now(),
  unique (id, org_id),
  unique (org_id, number),
  constraint cases_number check (number > 0),
  constraint cases_origin check (origin in ('hand', 'conversation', 'import', 'djen', 'passenger', 'agency')),
  constraint cases_stage check (stage in ('intake', 'documents', 'signature', 'drafting', 'ready', 'filed', 'closed', 'refused')),
  constraint cases_type check (case_type is null or char_length(case_type) between 1 and 80),
  constraint cases_note check (note is null or char_length(note) <= 2000),
  constraint cases_close_reason check (close_reason is null or char_length(close_reason) between 8 and 500),
  constraint cases_module_version check (module_version_id is null or module_key is not null)
);
create index cases_org_stage on cases.cases (org_id, stage, stage_since desc);
create index cases_area on cases.cases (area_id);
create index cases_module on cases.cases (module_key);
create index cases_module_version on cases.cases (module_version_id);
create index cases_area_script on cases.cases (area_script_id);
create index cases_responsible on cases.cases (responsible_id);
create index cases_opened_by on cases.cases (opened_by);
create index cases_close_acked_by on cases.cases (close_acked_by);

create table cases.parties (
  id uuid primary key default gen_random_uuid(),
  case_id uuid not null,
  org_id uuid not null,
  person_id uuid not null,
  role text not null,
  guardian_of uuid references cases.parties (id) on delete cascade,
  position smallint not null default 0,
  added_by uuid references core.profiles (id) on delete set null,
  added_at timestamptz not null default now(),
  foreign key (case_id, org_id) references cases.cases (id, org_id) on delete cascade,
  foreign key (person_id, org_id) references core.people (id, org_id),
  unique (case_id, person_id, role),
  constraint parties_role check (role in ('author', 'guardian')),
  constraint parties_guardian check ((role = 'guardian') = (guardian_of is not null))
);
create index parties_case on cases.parties (case_id, org_id);
create index parties_person on cases.parties (person_id, org_id);
create index parties_org on cases.parties (org_id);
create index parties_guardian_of on cases.parties (guardian_of);
create index parties_added_by on cases.parties (added_by);

create table cases.case_state (
  case_id uuid primary key,
  org_id uuid not null,
  holder text not null,
  why text not null,
  step text not null,
  step_since timestamptz not null,
  stagnant_after timestamptz,
  next_change_at timestamptz,
  flags text[] not null default '{}',
  lines jsonb not null default '[]'::jsonb,
  tab_marks jsonb not null default '{}'::jsonb,
  rule_version text not null,
  computed_rev bigint not null default 0,
  computed_at timestamptz not null default now(),
  foreign key (case_id, org_id) references cases.cases (id, org_id) on delete cascade,
  constraint case_state_holder check (holder in ('client', 'firm', 'platform', 'court', 'closed')),
  constraint case_state_step check (step in ('intake', 'documents', 'signature', 'drafting', 'filing', 'hearing',
    'judgment', 'payment', 'closed')),
  constraint case_state_lines check (jsonb_typeof(lines) = 'array'),
  constraint case_state_marks check (jsonb_typeof(tab_marks) = 'object')
);
create index case_state_org on cases.case_state (org_id, holder);
create index case_state_next on cases.case_state (next_change_at) where next_change_at is not null;

insert into ops.mark_sources (table_name, state, topic, firm_column, case_column, case_topic, reason, test_data) values
  ('core.people', 'marks', 'pessoas', 'org_id', null, null, null, true),
  ('cases.cases', 'marks', 'casos', 'org_id', 'id', 'cliente', null, true),
  ('cases.parties', 'marks', 'casos', 'org_id', 'case_id', 'cliente', null, false),
  ('cases.case_state', 'marks', 'casos', 'org_id', 'case_id', 'topo', null, false);
