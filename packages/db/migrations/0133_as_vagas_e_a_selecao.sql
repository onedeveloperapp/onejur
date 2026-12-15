-- 0133 · as vagas e a selecao · onejur · 2026-12-15
-- Tabelas, colunas, índices e dados. Função, procedimento, gatilho e política vão nos arquivos que se reaplicam
-- (packages/db/README.md).

-- The firm's hiring (docs/PLANO.md F11; parity TR-067 to TR-073; ONE's 0324, 0334 and 0335, with the owner's choices of
-- 2026-12-03 as drawn on the canvas of the Equipe): who manages the firm and the partners see the vacancies, each
-- interviewer only the one they interview for; a vacancy asks nothing Lei 9.029/1995 and the LGPD forbid (the rule
-- vaga-v1 of packages/rules, run by the backend, its version kept with each criterion: the SQL copy of ONE's
-- criterion_protected does not come back); OneJur reads each résumé without its picture and marks each criterion as
-- met, not met or not informed with its excerpt, never a score nor an order, and only a person moves a candidate; the
-- talent bank keeps only who agreed, and without that agreement a résumé goes when its vacancy closes; who writes on
-- WhatsApp about an open vacancy goes to its selection. The history of a candidate is ops.entity_events (entity
-- `candidate`), never a table of events.

-- The vacancy's public link is a core.access_links row of purpose `vacancy`: the firm publishes it wherever it wishes
-- and copies it again from the vacancy, so its token is kept as it is beside the hash every link keeps (docs/PLANO.md
-- 4.2); no other purpose keeps one.
alter table core.access_links add column token text;
alter table core.access_links add constraint access_links_published check (
  token is null or (purpose = 'vacancy' and token ~ '^[A-Za-z0-9_-]{20,64}$'));
create unique index access_links_token on core.access_links (token) where token is not null;

-- A vacancy: a draft, open with its public link, or closed. Its bond is one of the Time's (how the person would be
-- paid), its cost centre one of the books'. The rule's version that checked the criteria when it was published.
create table work.vacancies (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references core.firms (id) on delete cascade,
  title text not null,
  bond text,
  cost_center_id uuid,
  about text,
  status text not null default 'draft',
  link_id uuid references core.access_links (id) on delete set null,
  rule_version text,
  opened_at timestamptz,
  opened_by uuid references core.profiles (id) on delete set null,
  closed_at timestamptz,
  closed_by uuid references core.profiles (id) on delete set null,
  created_by uuid references core.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, org_id),
  foreign key (cost_center_id, org_id) references fin.cost_centers (id, org_id) on delete set null (cost_center_id),
  constraint vacancies_title check (title = btrim(title) and char_length(title) between 2 and 120
    and title !~ '[[:cntrl:]]'),
  constraint vacancies_bond check (bond is null or bond in ('socio', 'associado', 'empregado', 'estagiario', 'prestador')),
  constraint vacancies_about check (about is null or (char_length(about) between 1 and 2000 and about = btrim(about))),
  constraint vacancies_status check (status in ('draft', 'open', 'closed')),
  constraint vacancies_opened check (status = 'draft' or (opened_at is not null and rule_version is not null)),
  constraint vacancies_link check (status <> 'open' or link_id is not null),
  constraint vacancies_closed check ((status = 'closed') = (closed_at is not null)),
  constraint vacancies_rule check (rule_version is null or rule_version ~ '^vaga-v[0-9]+$')
);
create index vacancies_org on work.vacancies (org_id, status, created_at desc);
create index vacancies_cost_center on work.vacancies (cost_center_id);
create index vacancies_link on work.vacancies (link_id);
create index vacancies_opened_by on work.vacancies (opened_by);
create index vacancies_closed_by on work.vacancies (closed_by);
create index vacancies_created_by on work.vacancies (created_by);

-- A criterion of a vacancy, in its order, with what the rule said of it when it was saved or published (`factor`: the
-- reason it may not be asked, or none) and the rule's version. A vacancy with a criterion the rule flags never opens.
create table work.vacancy_criteria (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references core.firms (id) on delete cascade,
  vacancy_id uuid not null,
  position int not null,
  text text not null,
  factor text,
  rule_version text not null,
  unique (id, org_id),
  unique (vacancy_id, position),
  foreign key (vacancy_id, org_id) references work.vacancies (id, org_id) on delete cascade,
  constraint vacancy_criteria_text check (text = btrim(text) and char_length(text) between 2 and 160
    and text !~ '[[:cntrl:]]'),
  constraint vacancy_criteria_position check (position between 1 and 12),
  constraint vacancy_criteria_factor check (factor is null or factor ~ '^[a-z_]{2,40}$'),
  constraint vacancy_criteria_rule check (rule_version ~ '^vaga-v[0-9]+$')
);
create index vacancy_criteria_org on work.vacancy_criteria (org_id);

-- Who interviews for a vacancy: they see it and its candidates, and no other vacancy.
create table work.vacancy_interviewers (
  org_id uuid not null references core.firms (id) on delete cascade,
  vacancy_id uuid not null,
  user_id uuid not null references core.profiles (id) on delete cascade,
  primary key (vacancy_id, user_id),
  foreign key (vacancy_id, org_id) references work.vacancies (id, org_id) on delete cascade
);
create index vacancy_interviewers_user on work.vacancy_interviewers (user_id);
create index vacancy_interviewers_org on work.vacancy_interviewers (org_id);

-- A candidate: on a vacancy, or in the talent bank alone once theirs closed. Their column of the board (moved only by a
-- person, `moved_at` the last time one did), their résumé (purpose `hiring`, held while the candidate names it),
-- OneJur's reading of it (none with no résumé, waiting, read, or failed with its code), the agreement to stay in the
-- talent bank with the very text the person read and its end, and "não seguiu". The conversation they wrote from, when
-- they came by WhatsApp.
create table work.candidates (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references core.firms (id) on delete cascade,
  vacancy_id uuid,
  name text not null,
  email text,
  phone text,
  source text not null,
  stage text not null default 'inscritos',
  resume_file_id uuid,
  reading text not null default 'none',
  reading_code text,
  read_at timestamptz,
  bank_agreed_at timestamptz,
  bank_text text,
  bank_left_at timestamptz,
  not_followed_at timestamptz,
  moved_at timestamptz not null default now(),
  conversation_id uuid,
  created_by uuid references core.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, org_id),
  foreign key (vacancy_id, org_id) references work.vacancies (id, org_id) on delete set null (vacancy_id),
  foreign key (resume_file_id, org_id) references docs.files (id, org_id) on delete restrict,
  foreign key (conversation_id, org_id) references msg.conversations (id, org_id) on delete set null (conversation_id),
  constraint candidates_name check (name = btrim(name) and char_length(name) between 2 and 120
    and name !~ '[[:cntrl:]]'),
  constraint candidates_email check (email is null or (email = lower(btrim(email)) and char_length(email) <= 254
    and email ~ '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$')),
  constraint candidates_phone check (phone is null or phone ~ '^[0-9]{10,15}$'),
  constraint candidates_source check (source in ('site', 'whatsapp', 'indicacao', 'manual', 'banco')),
  constraint candidates_stage check (
    stage in ('inscritos', 'triagem', 'entrevista_rh', 'teste', 'entrevista_gestor', 'proposta', 'contratado')),
  constraint candidates_reading check (reading in ('none', 'waiting', 'read', 'failed')
    and (reading = 'none') = (resume_file_id is null)
    and (reading = 'failed') = (reading_code is not null)
    and (reading = 'read') = (read_at is not null)),
  constraint candidates_reading_code check (reading_code is null or reading_code ~ '^[a-z_]{2,40}$'),
  constraint candidates_bank check ((bank_agreed_at is null) = (bank_text is null)
    and (bank_left_at is null or bank_agreed_at is not null)
    and (bank_text is null or char_length(bank_text) between 20 and 600)),
  constraint candidates_place check (vacancy_id is not null or bank_agreed_at is not null)
);
create index candidates_vacancy on work.candidates (vacancy_id, stage, created_at);
create index candidates_org on work.candidates (org_id, created_at desc);
create unique index candidates_resume on work.candidates (resume_file_id) where resume_file_id is not null;
create index candidates_reading on work.candidates (created_at) where reading = 'waiting';
create index candidates_conversation on work.candidates (conversation_id);
create index candidates_created_by on work.candidates (created_by);

-- What OneJur read of a résumé for each criterion of the vacancy: met, not met or not informed, with the excerpt that
-- says it; a person may correct it, with the reason (by_one false). Never a score.
create table work.candidate_marks (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references core.firms (id) on delete cascade,
  candidate_id uuid not null,
  criterion_id uuid not null,
  state text not null,
  excerpt text,
  by_one boolean not null default true,
  corrected_by uuid references core.profiles (id) on delete set null,
  corrected_reason text,
  corrected_at timestamptz,
  created_at timestamptz not null default now(),
  unique (candidate_id, criterion_id),
  foreign key (candidate_id, org_id) references work.candidates (id, org_id) on delete cascade,
  foreign key (criterion_id, org_id) references work.vacancy_criteria (id, org_id) on delete cascade,
  constraint candidate_marks_state check (state in ('met', 'unmet', 'unknown')),
  constraint candidate_marks_excerpt check (excerpt is null or char_length(excerpt) between 1 and 400),
  constraint candidate_marks_correction check (by_one = (corrected_at is null)
    and (by_one or (corrected_reason is not null and char_length(corrected_reason) between 3 and 300)))
);
create index candidate_marks_org on work.candidate_marks (org_id);
create index candidate_marks_criterion on work.candidate_marks (criterion_id);
create index candidate_marks_corrected_by on work.candidate_marks (corrected_by);

-- What who interviews writes on a candidate after the talk.
create table work.candidate_comments (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references core.firms (id) on delete cascade,
  candidate_id uuid not null,
  author_id uuid references core.profiles (id) on delete set null,
  body text not null,
  created_at timestamptz not null default now(),
  foreign key (candidate_id, org_id) references work.candidates (id, org_id) on delete cascade,
  constraint candidate_comments_body check (body = btrim(body) and char_length(body) between 1 and 4000)
);
create index candidate_comments_candidate on work.candidate_comments (candidate_id, created_at);
create index candidate_comments_org on work.candidate_comments (org_id);
create index candidate_comments_author on work.candidate_comments (author_id);

-- A résumé: a PDF or a Word document of at most 10 MB, sent by the vacancy's public page or by who manages the
-- selection, never by the generic reservation (people false); one no candidate names within a day is taken back.
insert into ref.file_purposes (purpose, people, max_bytes, mimes, take_back_hours, description) values
  ('hiring', false, 10485760,
   array['application/pdf', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'], 24,
   'O currículo de quem se candidata a uma vaga do escritório.')
on conflict (purpose) do nothing;

insert into ops.mark_sources (table_name, state, topic, firm_column, reason, test_data) values
  ('work.vacancies', 'marks', 'equipe', 'org_id', null, false),
  ('work.vacancy_criteria', 'marks', 'equipe', 'org_id', null, false),
  ('work.vacancy_interviewers', 'marks', 'equipe', 'org_id', null, false),
  ('work.candidates', 'marks', 'equipe', 'org_id', null, true),
  ('work.candidate_marks', 'marks', 'equipe', 'org_id', null, true),
  ('work.candidate_comments', 'marks', 'equipe', 'org_id', null, true);

-- Who writes on WhatsApp about an open vacancy goes to its selection (TR-072): the conversation's path says so, never a
-- path of the funnel of clients.
alter table msg.conversation_flow drop constraint flow_path;
alter table msg.conversation_flow add constraint flow_path check (path is null
  or path in ('new', 'case', 'team', 'referred', 'triage', 'vacancy'));
