-- 0094 · as publicacoes e os prazos · onejur · 2026-12-14
-- Tabelas, colunas, índices e dados. Função, procedimento, gatilho e política vão nos arquivos que se reaplicam
-- (packages/db/README.md).


-- The publications of the DJEN and the deadlines they open (docs/PLANO.md F6; parity TB-023 to TB-030, TB-036 to
-- TB-043):
--
--   lawsuits.djen_reads          where the reading of each registration at the bar of a firm's person stands: the
--                                last day read whole, when it reads again, what the last reading said, what it could
--                                not keep. One row per registration and firm.
--   lawsuits.publications        one communication of the DJEN in a firm, once by its hash: the court's words as
--                                published, its lawsuit when the firm has it, its triage (by OneJur or a person) and
--                                who owes the acknowledgement.
--   lawsuits.publication_readings OneJur's one reading of a publication: the triage, the deadline and the hearing the
--                                text gives with what the rule accepted of them, and what the publication asks.
--   lawsuits.deadlines           a deadline of a lawsuit, counted by the rule over the court's calendar and confirmed
--                                by a person or by OneJur as the firm lets it.
--   lawsuits.djen_stand_in       development only: the communications the stand-in of the DJEN answers (the test
--                                court and the walks write them); production never reads it.
create table lawsuits.djen_reads (
  registration_id uuid not null references core.bar_registrations (id) on delete cascade,
  org_id uuid not null references core.firms (id) on delete cascade,
  through date,
  next_at timestamptz not null default now(),
  last_at timestamptz,
  last_code text,
  attempts int not null default 0,
  left_out int not null default 0,
  failed_at timestamptz,
  asked_by uuid references core.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  primary key (registration_id, org_id),
  constraint djen_reads_code check (last_code is null or last_code ~ '^[a-z_]{2,40}$'),
  constraint djen_reads_counts check (attempts >= 0 and left_out >= 0)
);
create index djen_reads_org on lawsuits.djen_reads (org_id);
create index djen_reads_next on lawsuits.djen_reads (next_at);

create table lawsuits.publications (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references core.firms (id) on delete cascade,
  hash text not null,
  court text not null,
  cnj text,
  available_on date not null,
  kind text not null,
  document_type text,
  body text not null,
  link text,
  unit text,
  class_name text,
  active boolean not null default true,
  cancel_reason text,
  cancelled_at timestamptz,
  parties jsonb not null default '[]'::jsonb,
  lawyers jsonb not null default '[]'::jsonb,
  origin text not null default 'oab',
  lawsuit_id uuid,
  case_id uuid,
  ack_user uuid references core.profiles (id) on delete set null,
  read_status text not null default 'waiting',
  category text,
  urgent boolean not null default false,
  triaged_by text,
  triaged_user uuid references core.profiles (id) on delete set null,
  triaged_at timestamptz,
  ack_owed boolean not null default false,
  deadline_settled_at timestamptz,
  deadline_settled_by uuid references core.profiles (id) on delete set null,
  acked_by uuid references core.profiles (id) on delete set null,
  acked_at timestamptz,
  captured_at timestamptz not null default now(),
  unique (id, org_id),
  unique (org_id, hash),
  foreign key (lawsuit_id, org_id) references lawsuits.lawsuits (id, org_id) on delete set null (lawsuit_id),
  foreign key (case_id, org_id) references cases.cases (id, org_id) on delete set null (case_id),
  constraint publications_hash check (char_length(hash) between 4 and 200),
  constraint publications_court check (court ~ '^[A-Z0-9]{2,8}$'),
  constraint publications_cnj check (cnj is null or cnj ~ '^[0-9]{20}$'),
  constraint publications_origin check (origin in ('oab', 'history', 'test')),
  constraint publications_read check (read_status in ('waiting', 'reading', 'read', 'failed', 'none')),
  constraint publications_category check (category is null or category in ('prazo', 'audiencia', 'decisao', 'pagamento',
    'ciencia', 'outro')),
  constraint publications_triaged check ((category is null) = (triaged_by is null)
    and (triaged_by is null or triaged_by in ('platform', 'person'))
    and (triaged_by is distinct from 'person' or triaged_user is not null or triaged_at is not null)),
  constraint publications_ack check (acked_at is null or not ack_owed),
  constraint publications_texts check (char_length(body) <= 200000 and char_length(kind) <= 80
    and coalesce(char_length(document_type), 0) <= 120 and coalesce(char_length(unit), 0) <= 300
    and coalesce(char_length(class_name), 0) <= 200 and coalesce(char_length(link), 0) <= 1000
    and coalesce(char_length(cancel_reason), 0) <= 1000),
  constraint publications_lists check (jsonb_typeof(parties) = 'array' and jsonb_typeof(lawyers) = 'array')
);
create index publications_org_day on lawsuits.publications (org_id, available_on desc);
create index publications_cnj on lawsuits.publications (org_id, cnj) where cnj is not null;
create index publications_lawsuit on lawsuits.publications (lawsuit_id) where lawsuit_id is not null;
create index publications_case on lawsuits.publications (case_id) where case_id is not null;
create index publications_waiting on lawsuits.publications (read_status) where read_status in ('waiting', 'reading');
create index publications_untriaged on lawsuits.publications (org_id) where category is null;
create index publications_ack on lawsuits.publications (org_id) where ack_owed;
create index publications_ack_user on lawsuits.publications (ack_user);
create index publications_triaged_user on lawsuits.publications (triaged_user);
create index publications_acked_by on lawsuits.publications (acked_by);
create index publications_settled_by on lawsuits.publications (deadline_settled_by);

create table lawsuits.publication_readings (
  publication_id uuid primary key,
  org_id uuid not null,
  triage jsonb,
  deadline jsonb,
  hearing jsonb,
  action jsonb,
  runs uuid[] not null default '{}',
  failure text,
  read_at timestamptz not null default now(),
  foreign key (publication_id, org_id) references lawsuits.publications (id, org_id) on delete cascade,
  constraint publication_readings_failure check (failure is null or failure ~ '^[a-z_]{2,40}$')
);
create index publication_readings_org on lawsuits.publication_readings (org_id);

create table lawsuits.deadlines (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references core.firms (id) on delete cascade,
  lawsuit_id uuid not null,
  case_id uuid not null,
  publication_id uuid,
  act text references ref.deadline_acts (slug) on delete set null,
  title text not null,
  days int not null,
  counting text not null default 'business',
  trigger text not null,
  start_on date not null,
  portal_on date,
  origin text not null,
  status text not null default 'counting',
  due_on date,
  internal_on date,
  rule text,
  count jsonb,
  counted_at timestamptz,
  count_failure text,
  confirmed_on date,
  confirmed_by uuid references core.profiles (id) on delete set null,
  confirmed_at timestamptz,
  confirmed_alone boolean not null default false,
  confirm_reason text,
  review_reason text,
  done_at timestamptz,
  done_by uuid references core.profiles (id) on delete set null,
  done_reason text,
  created_by uuid references core.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, org_id),
  foreign key (lawsuit_id, org_id) references lawsuits.lawsuits (id, org_id) on delete cascade,
  foreign key (case_id, org_id) references cases.cases (id, org_id) on delete cascade,
  foreign key (publication_id, org_id) references lawsuits.publications (id, org_id) on delete set null (publication_id),
  constraint deadlines_title check (char_length(btrim(title)) between 2 and 160),
  constraint deadlines_days check (days between 1 and 365),
  constraint deadlines_counting check (counting in ('business', 'calendar')),
  constraint deadlines_trigger check (trigger in ('publication', 'day')),
  constraint deadlines_origin check (origin in ('publication', 'person', 'hearing', 'judgment', 'import')),
  constraint deadlines_status check (status in ('counting', 'to_confirm', 'open', 'review', 'done', 'cancelled')),
  -- An open deadline has the day it is kept to; the day a person or OneJur confirmed.
  constraint deadlines_open check (status not in ('open', 'done') or confirmed_on is not null),
  constraint deadlines_codes check ((count_failure is null or count_failure ~ '^[a-z_]{2,40}$')
    and (review_reason is null or review_reason ~ '^[a-z_]{2,40}$')),
  constraint deadlines_texts check (coalesce(char_length(confirm_reason), 0) <= 500
    and coalesce(char_length(done_reason), 0) <= 500)
);
create index deadlines_lawsuit on lawsuits.deadlines (lawsuit_id, org_id);
create index deadlines_case on lawsuits.deadlines (case_id, org_id);
create index deadlines_org_due on lawsuits.deadlines (org_id, confirmed_on) where status = 'open';
create index deadlines_publication on lawsuits.deadlines (publication_id, org_id) where publication_id is not null;
create unique index deadlines_publication_act on lawsuits.deadlines (publication_id, act)
  where publication_id is not null and act is not null and status <> 'cancelled';
create index deadlines_confirmed_by on lawsuits.deadlines (confirmed_by);
create index deadlines_done_by on lawsuits.deadlines (done_by);
create index deadlines_created_by on lawsuits.deadlines (created_by);
create index deadlines_counting on lawsuits.deadlines (status) where status = 'counting';

create table lawsuits.djen_stand_in (
  id bigint generated always as identity primary key,
  uf text not null,
  number text not null,
  communication jsonb not null,
  created_at timestamptz not null default now(),
  constraint djen_stand_in_communication check (jsonb_typeof(communication) = 'object')
);
create index djen_stand_in_oab on lawsuits.djen_stand_in (uf, number);

-- The firm's own working days before the fatal day (parity TB-041): a default ('*') and one per act, 0 to 15 (0
-- turns it off); written by who decides for the firm or the controladoria.
create table lawsuits.internal_days (
  org_id uuid not null references core.firms (id) on delete cascade,
  act text not null default '*',
  days int not null,
  updated_by uuid references core.profiles (id) on delete set null,
  updated_at timestamptz not null default now(),
  primary key (org_id, act),
  constraint internal_days_act check (act = '*' or act ~ '^[a-z][a-z0-9_]{1,59}$'),
  constraint internal_days_days check (days between 0 and 15)
);
create index internal_days_updated_by on lawsuits.internal_days (updated_by);

insert into ops.sources (source, concurrency) values ('djen', 1) on conflict (source) do nothing;

insert into ref.work_kinds (kind, minutes, description) values
  ('lawsuits.djen_read', 2, 'Leu o DJEN de uma inscrição na OAB.'),
  ('lawsuits.publication_triaged', 2, 'Triou uma publicação do DJEN.'),
  ('lawsuits.publication_deadline', 5, 'Leu o prazo de uma publicação e o contou pela regra.'),
  ('lawsuits.deadline_counted', 5, 'Contou um prazo pelo calendário do tribunal.'),
  ('lawsuits.deadline_confirmed', 2, 'Confirmou um prazo pelo dia que a regra contou.');

insert into ops.mark_sources (table_name, state, topic, firm_column, case_column, case_topic, reason, test_data) values
  ('lawsuits.djen_reads', 'marks', 'publicacoes', 'org_id', null, null, null, true),
  ('lawsuits.publications', 'marks', 'publicacoes', 'org_id', 'case_id', 'publicacoes', null, true),
  ('lawsuits.publication_readings', 'exempt', null, 'org_id', null, null, 'Read with its publication, which marks the firm.', true),
  ('lawsuits.deadlines', 'marks', 'prazos', 'org_id', 'case_id', 'prazos', null, true),
  ('lawsuits.internal_days', 'marks', 'configuracao', 'org_id', null, null, null, true),
  ('lawsuits.djen_stand_in', 'exempt', null, null, null, null, 'The development stand-in of the DJEN; never a firm''s.', false);
