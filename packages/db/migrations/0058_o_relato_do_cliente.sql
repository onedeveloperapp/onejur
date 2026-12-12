-- 0058 · o relato do cliente · onejur · 2026-12-11
-- Tabelas, colunas, índices e dados. Função, procedimento, gatilho e política vão nos arquivos que se reaplicam
-- (packages/db/README.md).

-- The client's account of what happened (parity CA-030, CA-031, CA-032, CA-073): each account a client sent by the
-- link, a person of the firm wrote, or (with F4) the conversation brought, as text or as an audio OneJur transcribes;
-- the order of the facts OneJur writes from every account of the case; and the answers to what the account lacks.
create table cases.accounts (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references core.firms (id) on delete cascade,
  case_id uuid not null,
  party_id uuid references cases.parties (id) on delete set null,
  link_id uuid references cases.client_link_state (id) on delete set null,
  source text not null,
  kind text not null,
  file_id uuid,
  text text,
  state text not null default 'sending',
  failed_code text,
  run_id uuid references ai.runs (id) on delete set null,
  created_by uuid references core.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  ready_at timestamptz,
  foreign key (case_id, org_id) references cases.cases (id, org_id) on delete cascade,
  foreign key (file_id, org_id) references docs.files (id, org_id) on delete cascade,
  constraint accounts_source check (source in ('link', 'firm', 'chat')),
  constraint accounts_kind check (kind in ('audio', 'text') and (kind = 'audio') = (file_id is not null)),
  constraint accounts_text check (text is null or char_length(text) <= 30000),
  constraint accounts_state check (state in ('sending', 'transcribing', 'ready', 'failed')),
  constraint accounts_ready check ((state = 'ready') = (text is not null and ready_at is not null)),
  constraint accounts_failed check ((state = 'failed') = (failed_code is not null)),
  constraint accounts_failed_code check (failed_code is null or failed_code ~ '^[a-z_]{2,40}$')
);
create index accounts_case on cases.accounts (case_id, org_id, created_at);
create index accounts_org on cases.accounts (org_id);
create unique index accounts_file on cases.accounts (file_id) where file_id is not null;
create index accounts_party on cases.accounts (party_id);
create index accounts_link on cases.accounts (link_id);
create index accounts_run on cases.accounts (run_id);
create index accounts_created_by on cases.accounts (created_by);
create index accounts_transcribing on cases.accounts (created_at) where state = 'transcribing';

-- The order of the facts of a case (parity CA-031, CA-032): one per case, written by OneJur from every account ready
-- (cases.account_order), with what the accounts still lack and the questions that ask it, the other party and the
-- place of the facts when an account says them; checked by a person of the firm when the firm wants it (the decision
-- chronology), then confirmed by the client or said wrong, which writes it again.
create table cases.account_order (
  case_id uuid primary key,
  org_id uuid not null,
  state text not null default 'ordering',
  state_since timestamptz not null default now(),
  chronology text,
  missing text[] not null default '{}',
  questions jsonb not null default '[]'::jsonb,
  opponent jsonb,
  place jsonb,
  failed_code text,
  run_id uuid references ai.runs (id) on delete set null,
  approval_id uuid references ai.approvals (id) on delete set null,
  decided_how text,
  rounds smallint not null default 0,
  client_answer text,
  client_note text,
  client_at timestamptz,
  firm_note text,
  updated_at timestamptz not null default now(),
  foreign key (case_id, org_id) references cases.cases (id, org_id) on delete cascade,
  constraint account_order_state check (state in ('ordering', 'to_approve', 'ready', 'failed', 'rejected')),
  constraint account_order_ready check (state not in ('ready', 'to_approve') or chronology is not null),
  constraint account_order_chronology check (chronology is null or char_length(chronology) <= 20000),
  constraint account_order_missing check (missing <@ array['aviso', 'solucao', 'chegada', 'assistencia', 'gastos',
    'consequencias', 'parte', 'pedido']::text[]),
  constraint account_order_questions check (jsonb_typeof(questions) = 'array'),
  constraint account_order_failed check ((state = 'failed') = (failed_code is not null)),
  constraint account_order_decided check (decided_how is null or decided_how in ('onejur', 'person')),
  constraint account_order_client check (
    (client_answer is null or client_answer in ('confirmed', 'contested'))
    and (client_answer is null) = (client_at is null)
    and (client_answer = 'contested') = (client_note is not null)),
  constraint account_order_notes check (
    coalesce(char_length(client_note), 0) <= 2000 and coalesce(char_length(firm_note), 0) <= 2000)
);
create index account_order_org on cases.account_order (org_id, state);
create index account_order_run on cases.account_order (run_id);
create index account_order_approval on cases.account_order (approval_id);

-- The answers to what the account lacks (parity CA-032): each question of a round, with its answer, given by the
-- client on the link or by a person of the firm for them.
create table cases.answers (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null,
  case_id uuid not null,
  round smallint not null,
  code text not null,
  question text not null,
  answer text,
  answered_by text,
  answered_person uuid references core.profiles (id) on delete set null,
  answered_at timestamptz,
  created_at timestamptz not null default now(),
  unique (case_id, round, code),
  foreign key (case_id, org_id) references cases.cases (id, org_id) on delete cascade,
  constraint answers_round check (round between 1 and 9),
  constraint answers_code check (code in ('aviso', 'solucao', 'chegada', 'assistencia', 'gastos', 'consequencias',
    'parte', 'pedido')),
  constraint answers_question check (char_length(question) between 3 and 400),
  constraint answers_answer check (answer is null or char_length(answer) between 1 and 4000),
  constraint answers_by check (
    (answer is null) = (answered_at is null) and (answer is null) = (answered_by is null)
    and (answered_by is null or answered_by in ('client', 'firm'))
    and (answered_by = 'firm') = (answered_person is not null))
);
create index answers_case on cases.answers (case_id, org_id, round);
create index answers_org on cases.answers (org_id);
create index answers_person on cases.answers (answered_person);

insert into ops.mark_sources (table_name, state, topic, firm_column, case_column, case_topic, reason, test_data) values
  ('cases.accounts', 'marks', 'casos', 'org_id', 'case_id', 'cliente', null, false),
  ('cases.account_order', 'marks', 'casos', 'org_id', 'case_id', 'cliente', null, false),
  ('cases.answers', 'marks', 'casos', 'org_id', 'case_id', 'cliente', null, false);

-- An audio of an account: what a phone records and WhatsApp carries, at most 25 MB (some twenty minutes), kept by the
-- case.
insert into ref.file_purposes (purpose, people, max_bytes, mimes, take_back_hours, description) values
  ('account_audio', false, 26214400, array['audio/ogg', 'audio/mpeg', 'audio/mp4', 'audio/aac', 'audio/amr'], null,
   'O áudio em que uma pessoa conta o que aconteceu, que o OneJur transcreve.')
on conflict (purpose) do nothing;
