-- 0095 · as audiencias e as sessoes · onejur · 2026-12-14
-- Tabelas, colunas, índices e dados. Função, procedimento, gatilho e política vão nos arquivos que se reaplicam
-- (packages/db/README.md).


-- The hearings and the sessions of judgment (docs/PLANO.md F6, pronto 6; parity TB-049 to TB-057):
--
--   lawsuits.hearing_contacts   the firm's list of who goes to a hearing with no account in OneJur, with a WhatsApp,
--                               chosen again for the next ones (TB-050).
--   lawsuits.hearings           a hearing of a lawsuit: its kind, its moment in the court's zone, presencial, by video
--                               or both, with place or link, who goes (a person of the firm or of the list), where it
--                               came from (a publication OneJur read, or a person) and what it gave (TB-049, TB-052).
--   lawsuits.judgment_sessions  the session of judgment of an appeal, never a hearing and never told to the client,
--                               with the limit to register for oral argument counted by the court's rule (TB-057).
create table lawsuits.hearing_contacts (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references core.firms (id) on delete cascade,
  name text not null,
  phone text not null,
  created_by uuid references core.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  unique (id, org_id),
  unique (org_id, phone),
  constraint hearing_contacts_name check (char_length(btrim(name)) between 2 and 120),
  constraint hearing_contacts_phone check (phone ~ '^55[1-9][0-9]{9,10}$')
);
create index hearing_contacts_created_by on lawsuits.hearing_contacts (created_by);

create table lawsuits.hearings (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references core.firms (id) on delete cascade,
  lawsuit_id uuid not null,
  case_id uuid not null,
  publication_id uuid,
  kind text not null default 'outra',
  starts_at timestamptz not null,
  zone text not null default 'America/Sao_Paulo',
  mode text not null default 'presencial',
  place text,
  link text,
  attendee_user uuid references core.profiles (id) on delete set null,
  attendee_contact uuid,
  attendee_alone boolean not null default false,
  origin text not null,
  status text not null default 'scheduled',
  cancel_reason text,
  result text,
  result_note text,
  settlement_cents bigint,
  settlement_due_on date,
  reported_by uuid references core.profiles (id) on delete set null,
  reported_at timestamptz,
  created_by uuid references core.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, org_id),
  foreign key (lawsuit_id, org_id) references lawsuits.lawsuits (id, org_id) on delete cascade,
  foreign key (case_id, org_id) references cases.cases (id, org_id) on delete cascade,
  foreign key (publication_id, org_id) references lawsuits.publications (id, org_id) on delete set null (publication_id),
  foreign key (attendee_contact, org_id) references lawsuits.hearing_contacts (id, org_id)
    on delete set null (attendee_contact),
  constraint hearings_kind check (kind in ('conciliacao', 'instrucao', 'una', 'outra')),
  constraint hearings_zone check (zone ~ '^America/[A-Za-z_]+$'),
  constraint hearings_mode check (mode in ('presencial', 'videoconferencia', 'hibrida')),
  constraint hearings_link check (link is null or link ~ '^https://'),
  constraint hearings_origin check (origin in ('publication', 'person')),
  constraint hearings_status check (status in ('scheduled', 'held', 'cancelled')),
  constraint hearings_result check (result is null or result in ('acordo', 'sem_acordo', 'instrucao', 'sentenca', 'outro')),
  constraint hearings_held check ((status = 'held') = (result is not null)),
  constraint hearings_one_attendee check (attendee_user is null or attendee_contact is null),
  constraint hearings_settlement check (coalesce(settlement_cents, 1) > 0),
  constraint hearings_texts check (coalesce(char_length(place), 0) <= 300 and coalesce(char_length(link), 0) <= 500
    and coalesce(char_length(cancel_reason), 0) <= 500 and coalesce(char_length(result_note), 0) <= 2000)
);
create index hearings_lawsuit on lawsuits.hearings (lawsuit_id, org_id);
create index hearings_case on lawsuits.hearings (case_id, org_id);
create index hearings_org_start on lawsuits.hearings (org_id, starts_at) where status = 'scheduled';
create unique index hearings_publication on lawsuits.hearings (publication_id) where publication_id is not null;
create index hearings_attendee_user on lawsuits.hearings (attendee_user);
create index hearings_attendee_contact on lawsuits.hearings (attendee_contact, org_id);
create index hearings_reported_by on lawsuits.hearings (reported_by);
create index hearings_created_by on lawsuits.hearings (created_by);

create table lawsuits.judgment_sessions (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references core.firms (id) on delete cascade,
  lawsuit_id uuid not null,
  case_id uuid not null,
  publication_id uuid,
  body text not null default 'turma',
  session_kind text not null,
  session_on date not null,
  session_hour text,
  pauta_on date,
  limit_on date,
  limit_hour text,
  limit_rule jsonb,
  limit_failure text,
  oral text not null default 'pending',
  oral_by uuid references core.profiles (id) on delete set null,
  oral_at timestamptz,
  origin text not null,
  status text not null default 'scheduled',
  created_by uuid references core.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, org_id),
  foreign key (lawsuit_id, org_id) references lawsuits.lawsuits (id, org_id) on delete cascade,
  foreign key (case_id, org_id) references cases.cases (id, org_id) on delete cascade,
  foreign key (publication_id, org_id) references lawsuits.publications (id, org_id) on delete set null (publication_id),
  constraint judgment_sessions_kind check (session_kind in ('virtual', 'presencial')),
  constraint judgment_sessions_hours check ((session_hour is null or session_hour ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$')
    and (limit_hour is null or limit_hour ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$')),
  constraint judgment_sessions_oral check (oral in ('pending', 'registered', 'declined')),
  constraint judgment_sessions_origin check (origin in ('publication', 'person')),
  constraint judgment_sessions_status check (status in ('scheduled', 'withdrawn')),
  constraint judgment_sessions_body check (char_length(body) between 2 and 40),
  constraint judgment_sessions_failure check (limit_failure is null or limit_failure ~ '^[a-z_]{2,40}$')
);
create index judgment_sessions_lawsuit on lawsuits.judgment_sessions (lawsuit_id, org_id);
create index judgment_sessions_case on lawsuits.judgment_sessions (case_id, org_id);
create unique index judgment_sessions_publication on lawsuits.judgment_sessions (publication_id)
  where publication_id is not null;
create index judgment_sessions_oral_by on lawsuits.judgment_sessions (oral_by);
create index judgment_sessions_created_by on lawsuits.judgment_sessions (created_by);

insert into ref.work_kinds (kind, minutes, description) values
  ('lawsuits.hearing_recorded', 5, 'Registrou uma audiência que uma publicação marcou.'),
  ('lawsuits.hearing_attendee', 1, 'Escolheu quem vai à audiência: o advogado do processo.'),
  ('lawsuits.session_limit', 5, 'Contou o limite de inscrição para sustentação oral pela regra do tribunal.');

insert into ops.mark_sources (table_name, state, topic, firm_column, case_column, case_topic, reason, test_data) values
  ('lawsuits.hearing_contacts', 'marks', 'audiencias', 'org_id', null, null, null, true),
  ('lawsuits.hearings', 'marks', 'audiencias', 'org_id', 'case_id', 'audiencias', null, true),
  ('lawsuits.judgment_sessions', 'marks', 'audiencias', 'org_id', 'case_id', 'audiencias', null, true);

-- The zone a court says its hours in (parity TB-001; the old 0037): a hearing is read in it. The comarcas of a court
-- that keep another zone (in the TJAM, the TJPE) are a person's word on the hearing.
alter table ref.courts add column zone text not null default 'America/Sao_Paulo',
  add constraint courts_zone check (zone ~ '^America/[A-Za-z_]+$');

-- A hearing's start changes a screen with time alone (the next one, the one past with no word).
insert into ops.time_sources (table_name, column_name, topic) values ('lawsuits.hearings', 'starts_at', 'audiencias');
