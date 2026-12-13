-- 0087 · a peca escrita pelo onejur · onejur · 2026-12-13
-- Tabelas, colunas, índices e dados. Função, procedimento, gatilho e política vão nos arquivos que se reaplicam
-- (packages/db/README.md).


-- The piece OneJur writes for a planned lawsuit (parity IA-032 to IA-040, IA-050; docs/PLANO.md F5): written by the AI
-- from the firm's model (or the platform's, where the firm has none of that use and the platform has one), the case's
-- facts and the library, with nobody's name or identifier in what the AI reads; read by the rule @onejur/rules/peca
-- (its sources, what is left to complete, the marks the AI left); approved once, on the version and its hash, by a
-- lawyer or by OneJur through the same gate where the firm lets it (piece_text); then issued on the firm's paper, its
-- marks filled from the lawsuit, with no mark nor code of OneJur: the piece is the firm's.
--
--   lawsuits.pieces          one piece of a lawsuit and where it stands: writing (OneJur writes or rewrites it), review
--                            (a version waits for a lawyer), approved, issued (its PDF kept), failed (with why: no
--                            model of that use, the AI could not); the model it was written from; who approved which
--                            version, with its hash; a lawyer's request for the next version while OneJur rewrites it;
--                            and what the issue lacked of the lawsuit.
--   lawsuits.piece_versions  each version, OneJur's or a person's, with what the AI asked to check, what was read of it
--                            (sources, what is left, the blockers of the gate) and its hash.
create table lawsuits.pieces (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null,
  case_id uuid not null,
  lawsuit_id uuid not null,
  kind text not null default 'peticao',
  status text not null default 'writing',
  model_ref text,
  version int not null default 0,
  revise_note text,
  approved_version int,
  approved_hash text,
  approved_by uuid references core.profiles (id) on delete set null,
  approved_alone boolean not null default false,
  approved_at timestamptz,
  file_id uuid,
  issued_at timestamptz,
  issue_missing text[],
  failure text,
  requested_by uuid references core.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, org_id),
  unique (lawsuit_id, kind),
  foreign key (case_id, org_id) references cases.cases (id, org_id) on delete cascade,
  foreign key (lawsuit_id, org_id) references lawsuits.lawsuits (id, org_id) on delete cascade,
  foreign key (file_id, org_id) references docs.files (id, org_id),
  constraint pieces_kind check (kind = 'peticao' or kind ~ '^[a-z][a-z0-9_]{2,40}$'),
  constraint pieces_status check (status in ('writing', 'review', 'approved', 'issued', 'failed')),
  constraint pieces_approved check ((approved_version is null) = (approved_at is null)
    and (approved_version is null) = (approved_hash is null)),
  constraint pieces_failure check ((status = 'failed') = (failure is not null) and (failure is null or failure in (
    'no_model', 'no_provider', 'answer_unusable', 'gave_up'))),
  constraint pieces_note check (revise_note is null or char_length(revise_note) between 3 and 2000)
);
create index pieces_case on lawsuits.pieces (case_id, org_id);
create index pieces_approved_by on lawsuits.pieces (approved_by);
create index pieces_requested_by on lawsuits.pieces (requested_by);
create index pieces_file on lawsuits.pieces (file_id, org_id);

create table lawsuits.piece_versions (
  piece_id uuid not null,
  org_id uuid not null,
  number int not null,
  body text not null,
  author text not null,
  note text,
  notes jsonb not null default '[]'::jsonb,
  reading jsonb not null,
  hash text not null,
  run_id uuid references ai.runs (id) on delete set null,
  created_by uuid references core.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  primary key (piece_id, number),
  foreign key (piece_id, org_id) references lawsuits.pieces (id, org_id) on delete cascade,
  constraint piece_versions_number check (number > 0),
  constraint piece_versions_author check (author in ('onejur', 'person')),
  constraint piece_versions_body check (char_length(body) <= 300000),
  constraint piece_versions_reading check (jsonb_typeof(reading) = 'object' and jsonb_typeof(reading -> 'blockers') = 'array'),
  constraint piece_versions_hash check (hash ~ '^[0-9a-f]{64}$')
);
create index piece_versions_org on lawsuits.piece_versions (org_id);
create index piece_versions_run on lawsuits.piece_versions (run_id);
create index piece_versions_created_by on lawsuits.piece_versions (created_by);

insert into ref.work_kinds (kind, minutes, description) values
  ('lawsuits.piece_written', 60, 'Escreveu uma peça a partir do modelo, dos fatos e da biblioteca.'),
  ('lawsuits.piece_approved', 10, 'Conferiu e aprovou uma peça pelo portão das fontes e do que faltava.');

insert into ops.mark_sources (table_name, state, topic, firm_column, case_column, case_topic, reason, test_data) values
  ('lawsuits.pieces', 'marks', 'casos', 'org_id', 'case_id', 'pecas', null, true),
  ('lawsuits.piece_versions', 'exempt', null, 'org_id', null, null, 'Read with its piece, which marks the case.', true);
