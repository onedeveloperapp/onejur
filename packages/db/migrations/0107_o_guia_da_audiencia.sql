-- 0107 · o guia da audiencia · onejur · 2026-12-14
-- Tabelas, colunas, índices e dados. Função, procedimento, gatilho e política vão nos arquivos que se reaplicam
-- (packages/db/README.md).


-- The guide of a hearing for who goes (parity TB-051; docs/PLANO.md F6, 4.5 line 52): two business days before, OneJur
-- writes it with the AI from what the case has (the hearing, who claims and how much, the client's account in order,
-- the documents accepted, the piece that went to court): the case in a few lines, its strong points, the defences the
-- other side may raise with the answers, the questions to the client, the points of attention and the settlement talk,
-- said as OneJur's, which may err. It rings on the bell of who goes and of the lawsuit's lawyers; the WhatsApp waits for
-- the Meta app (TB-A14).
--   lawsuits.hearing_briefs  each hearing's guide, written once (again if the hearing moves), with the run that wrote it.
create table lawsuits.hearing_briefs (
  hearing_id uuid primary key,
  org_id uuid not null references core.firms (id) on delete cascade,
  case_id uuid not null,
  for_starts_at timestamptz not null,
  state text not null default 'written',
  output jsonb,
  run_id uuid references ai.runs (id) on delete set null,
  failure text,
  written_at timestamptz not null default now(),
  foreign key (hearing_id, org_id) references lawsuits.hearings (id, org_id) on delete cascade,
  foreign key (case_id, org_id) references cases.cases (id, org_id) on delete cascade,
  constraint hearing_briefs_state check (state in ('written', 'failed')),
  constraint hearing_briefs_output check ((state = 'written') = (output is not null)),
  constraint hearing_briefs_failure check (failure is null or failure ~ '^[a-z_]{2,40}$')
);
create index hearing_briefs_org on lawsuits.hearing_briefs (org_id);
create index hearing_briefs_case on lawsuits.hearing_briefs (case_id, org_id);
create index hearing_briefs_run on lawsuits.hearing_briefs (run_id);

insert into ref.work_kinds (kind, minutes, description) values
  ('lawsuits.hearing_brief', 40, 'Escreveu o guia de uma audiência para quem vai.');

insert into ops.mark_sources (table_name, state, topic, firm_column, case_column, case_topic, reason, test_data) values
  ('lawsuits.hearing_briefs', 'marks', 'processos', 'org_id', 'case_id', 'processos', null, true);
