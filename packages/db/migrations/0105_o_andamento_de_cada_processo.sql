-- 0105 · o andamento de cada processo · onejur · 2026-12-14
-- Tabelas, colunas, índices e dados. Função, procedimento, gatilho e política vão nos arquivos que se reaplicam
-- (packages/db/README.md).


-- The course of each lawsuit (parity TB-061; docs/PLANO.md F6, 4.5 line 27): each lawsuit with a number is read at its
-- court by the number alone, never with a lawyer's login: TJGO's Projudi through its public web service, one call at a
-- time and at night between 22h and 6h out of courtesy, at once when a person asks; elsewhere the aggregator the
-- platform set, when there is one. The last reading is kept, and each movement once by the source's own id, with the
-- court's words; the movements not seen are counted until a person says they saw them; a reading that stopped is tried
-- again a week later, three times at most, before a person is called; a lawsuit in secret shows nothing.
--   lawsuits.course_reads  the state of each lawsuit's reading: the source, when next, the last, the failures.
--   lawsuits.movements     each movement once, with who saw it.
create table lawsuits.course_reads (
  lawsuit_id uuid primary key,
  org_id uuid not null references core.firms (id) on delete cascade,
  source text,
  next_at timestamptz not null default now(),
  last_read_at timestamptz,
  last_ok_at timestamptz,
  found boolean,
  secret boolean not null default false,
  unit text,
  class_name text,
  status text,
  final_on date,
  failures int not null default 0,
  failure text,
  asked_by uuid references core.profiles (id) on delete set null,
  foreign key (lawsuit_id, org_id) references lawsuits.lawsuits (id, org_id) on delete cascade,
  constraint course_reads_source check (source is null or source ~ '^[a-z_]{2,20}$'),
  constraint course_reads_failure check (failure is null or failure ~ '^[a-z_]{2,40}$'),
  constraint course_reads_failures check (failures between 0 and 100),
  constraint course_reads_texts check (coalesce(char_length(unit), 0) <= 300 and coalesce(char_length(class_name), 0) <= 200
    and coalesce(char_length(status), 0) <= 120)
);
create index course_reads_org on lawsuits.course_reads (org_id);
create index course_reads_next on lawsuits.course_reads (next_at);
create index course_reads_asked_by on lawsuits.course_reads (asked_by);

create table lawsuits.movements (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references core.firms (id) on delete cascade,
  lawsuit_id uuid not null,
  case_id uuid not null,
  source text not null,
  source_id text not null,
  at timestamptz not null,
  title text not null,
  detail text,
  by_name text,
  seen_at timestamptz,
  seen_by uuid references core.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  unique (lawsuit_id, source, source_id),
  foreign key (lawsuit_id, org_id) references lawsuits.lawsuits (id, org_id) on delete cascade,
  foreign key (case_id, org_id) references cases.cases (id, org_id) on delete cascade,
  constraint movements_texts check (char_length(source_id) between 1 and 200 and char_length(title) between 1 and 500
    and coalesce(char_length(detail), 0) <= 4000 and coalesce(char_length(by_name), 0) <= 200)
);
create index movements_lawsuit on lawsuits.movements (lawsuit_id, at desc);
create index movements_case on lawsuits.movements (case_id, org_id);
create index movements_org on lawsuits.movements (org_id);
create index movements_seen_by on lawsuits.movements (seen_by);
create index movements_unseen on lawsuits.movements (lawsuit_id) where seen_at is null;

insert into ops.sources (source, concurrency) values ('court_course', 1) on conflict (source) do nothing;

insert into ref.work_kinds (kind, minutes, description) values
  ('lawsuits.course_read', 3, 'Leu no tribunal o andamento de um processo pelo número.');

insert into ops.mark_sources (table_name, state, topic, firm_column, case_column, case_topic, reason, test_data) values
  ('lawsuits.course_reads', 'exempt', null, 'org_id', null, null, 'Read with its lawsuit, which marks the case.', true),
  ('lawsuits.movements', 'marks', 'processos', 'org_id', 'case_id', 'processos', null, true);
