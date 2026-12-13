-- 0090 · os fatos da peticao que o cliente confere · onejur · 2026-12-13
-- Tabelas, colunas, índices e dados. Função, procedimento, gatilho e política vão nos arquivos que se reaplicam
-- (packages/db/README.md).


-- The facts of the petition the client checks (parity IA-044; docs/PLANO.md F5): once a version of the petition has
-- nothing left to complete, OneJur writes its facts again in plain words, in the second person, for the client
-- (lawsuits.piece_facts_write, the task caso.peca.fatos_cliente, with nobody's name or identifier in what the AI
-- reads); the client reads them on their link and confirms them or says what is wrong, told on WhatsApp and reminded
-- once a day later by the process notices (notice.piece_facts). OneJur approves the petition by itself only once the
-- client confirmed the facts of that version, or the firm waived the check saying why. A correction of a petition not
-- approved sends it back to the AI with the client's words; of an approved one, it waits for a lawyer.
create table lawsuits.piece_facts (
  piece_id uuid primary key,
  org_id uuid not null,
  case_id uuid not null,
  version int not null,
  body text,
  status text not null default 'writing',
  ready_at timestamptz,
  client_note text,
  answered_at timestamptz,
  waived_by uuid references core.profiles (id) on delete set null,
  waived_reason text,
  run_id uuid references ai.runs (id) on delete set null,
  failure text,
  updated_at timestamptz not null default now(),
  foreign key (piece_id, org_id) references lawsuits.pieces (id, org_id) on delete cascade,
  foreign key (case_id, org_id) references cases.cases (id, org_id) on delete cascade,
  constraint piece_facts_status check (status in ('writing', 'ready', 'confirmed', 'corrected', 'waived', 'failed')),
  constraint piece_facts_body check (body is null or char_length(body) <= 8000),
  constraint piece_facts_ready check ((status in ('ready', 'confirmed', 'corrected')) <= (body is not null and ready_at is not null)),
  constraint piece_facts_note check ((status = 'corrected') = (client_note is not null)
    and (client_note is null or char_length(client_note) between 3 and 2000)),
  constraint piece_facts_waived check ((status = 'waived') = (waived_reason is not null)
    and (waived_reason is null or char_length(waived_reason) between 4 and 500)),
  constraint piece_facts_failed check ((status = 'failed') = (failure is not null))
);
create index piece_facts_case on lawsuits.piece_facts (case_id, org_id);
create index piece_facts_waived_by on lawsuits.piece_facts (waived_by);
create index piece_facts_run on lawsuits.piece_facts (run_id);

insert into ref.work_kinds (kind, minutes, description) values
  ('lawsuits.piece_facts_written', 15, 'Escreveu os fatos da petição em palavras simples para o cliente conferir.');

insert into ops.mark_sources (table_name, state, topic, firm_column, case_column, case_topic, reason, test_data) values
  ('lawsuits.piece_facts', 'marks', 'casos', 'org_id', 'case_id', 'pecas', null, true);
