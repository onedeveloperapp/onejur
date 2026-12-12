-- 0057 · a importacao da carteira · onejur · 2026-12-11
-- Tabelas, colunas, índices e dados. Função, procedimento, gatilho e política vão nos arquivos que se reaplicam
-- (packages/db/README.md).

-- The import of a portfolio (docs/PLANO.md F3, pronto 5; parity CA-086, CA-087, CA-088, CA-091): a firm's lawsuits
-- from the system it used before, read in the browser and turned into cases, the same lawsuit never opened twice and
-- an undo that removes only what nobody touched.
--
-- ref.courts: the courts a lawsuit's number names (Resolução CNJ 65/2008: the segment J and the court TR), the state
-- courts, the labour and the federal regional courts, with the states each serves (seeds/ref/courts.sql). Which court
-- a TR names is data, never a constant in code.
create table ref.courts (
  acronym text primary key,
  name text not null,
  justice text not null,
  uf text,
  ufs text[] not null default '{}',
  cnj_segment text not null,
  cnj_code text not null,
  unique (cnj_segment, cnj_code),
  constraint courts_acronym check (acronym ~ '^(TJ[A-Z]{2,3}|TRT[0-9]{1,2}|TRF[0-9])$'),
  constraint courts_name check (char_length(btrim(name)) between 4 and 120),
  constraint courts_justice check (justice in ('estadual', 'trabalho', 'federal') and (justice = 'estadual') = (uf is not null)),
  constraint courts_uf check (uf is null or uf ~ '^[A-Z]{2}$'),
  constraint courts_ufs check (ufs <@ array['AC', 'AL', 'AP', 'AM', 'BA', 'CE', 'DF', 'ES', 'GO', 'MA', 'MT', 'MS', 'MG',
    'PA', 'PB', 'PR', 'PE', 'PI', 'RJ', 'RN', 'RS', 'RO', 'RR', 'SC', 'SP', 'SE', 'TO']::text[]),
  constraint courts_code check (cnj_segment ~ '^[0-9]$' and cnj_code ~ '^[0-9]{2}$')
);

-- A lawsuit of a case (docs/PLANO.md 4.2, the schema lawsuits; F6 widens it): its unique number, the court it names, its
-- unit and kind, the day it was distributed and its class. One number is one lawsuit in a firm, whoever brought it.
create schema if not exists lawsuits;

create table lawsuits.lawsuits (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references core.firms (id) on delete cascade,
  case_id uuid not null,
  cnj text not null,
  court text not null references ref.courts (acronym),
  kind text,
  unit text,
  comarca text,
  class_name text,
  filed_on date,
  origin text not null,
  created_by uuid references core.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  unique (id, org_id),
  unique (org_id, cnj),
  foreign key (case_id, org_id) references cases.cases (id, org_id) on delete cascade,
  constraint lawsuits_cnj check (cnj ~ '^[0-9]{20}$'),
  constraint lawsuits_kind check (kind is null or kind in ('juizado', 'comum')),
  constraint lawsuits_origin check (origin in ('import', 'filing', 'djen')),
  constraint lawsuits_texts check (
    coalesce(char_length(unit), 0) <= 200 and coalesce(char_length(comarca), 0) <= 120
    and coalesce(char_length(class_name), 0) <= 80)
);
create index lawsuits_case on lawsuits.lawsuits (case_id, org_id);
create index lawsuits_court on lawsuits.lawsuits (court);
create index lawsuits_created_by on lawsuits.lawsuits (created_by);

-- No batch was ever written before this one; any row a test left takes the one kind there is.
update ops.import_batches set kind = 'portfolio' where kind <> 'portfolio';

-- A batch of the import: where it came from and its moments. A batch whose lines were never written (received) is
-- forgotten at expires_at (ops.import_expire), its clients' data with it.
alter table ops.import_batches
  add column source text,
  add column file_name text,
  add column committed_at timestamptz,
  add column done_at timestamptz,
  add column reverted_at timestamptz,
  add column expires_at timestamptz not null default now() + interval '7 days',
  add constraint import_batches_kind check (kind in ('portfolio')),
  add constraint import_batches_texts check (
    coalesce(char_length(source), 0) <= 60 and coalesce(char_length(file_name), 0) <= 200),
  drop constraint import_batches_state,
  add constraint import_batches_state check (state in ('received', 'applying', 'done', 'reverting', 'reverted'));
create index import_batches_org on ops.import_batches (org_id, created_at desc);
create index import_batches_created_by on ops.import_batches (created_by);
create index import_batches_expires on ops.import_batches (expires_at) where state = 'received';

-- A line of a batch: what it did (created a case, found the lawsuit the firm has, refused with its code, kept by the
-- undo because someone touched its case, undone), the case and the person it wrote, whether the person was new.
alter table ops.import_rows
  add column case_id uuid,
  add column person_id uuid,
  add column person_created boolean not null default false,
  add column decided_at timestamptz,
  drop constraint import_rows_outcome,
  add constraint import_rows_outcome check (outcome in ('pending', 'created', 'exists', 'refused', 'kept', 'reverted')),
  add constraint import_rows_line check (line > 0),
  add constraint import_rows_code check (code is null or code ~ '^[a-z_]{2,40}$');
create index import_rows_open on ops.import_rows (batch_id, outcome, line);
create index import_rows_case on ops.import_rows (case_id) where case_id is not null;
create index import_rows_person on ops.import_rows (person_id) where person_id is not null;

insert into ops.mark_sources (table_name, state, topic, firm_column, case_column, case_topic, reason, test_data) values
  ('ref.courts', 'reference', null, null, null, null, null, false),
  ('lawsuits.lawsuits', 'marks', 'casos', 'org_id', 'case_id', 'topo', null, true);
