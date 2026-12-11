-- 0033 · ler um documento para preencher · onejur · 2026-12-11
-- Tabelas, colunas, índices e dados. Função, procedimento, gatilho e política vão nos arquivos que se reaplicam
-- (packages/db/README.md).


-- F2.5, the first part (docs/PLANO.md 4.7; parity IA-064 to IA-066): a person sends a document to start a
-- registration, OneJur reads it, and the form shows what was read for the person to confirm.
--
--   ai.document_reads   one reading of a file of the firm, asked by a person who waits for it: an identity or a proof of
--                       address (a person's fields), a filing's receipt (the lawsuit's number and the day) or a cost's
--                       receipt. Run by the job ai.document_read on the interactive lane, never inside the request; the
--                       worker runs the reading rule of @onejur/rules over the model's answer and keeps only what passes
--                       the form's checks (result), never the answer itself. The row goes with its file, so a file
--                       sent only to be read is still taken back once nothing names it.
--   reading             a purpose of file: what a person sends to be read, taken back a day after if nothing names it.
--   document_reads_per_day   the most readings a firm asks in a day of Brasília (the old platform's 200).
create table ai.document_reads (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references core.firms (id) on delete cascade,
  file_id uuid not null,
  reading text not null,
  requested_by uuid references core.profiles (id) on delete set null,
  requested_at timestamptz not null default now(),
  status text not null default 'waiting',
  run_id uuid references ai.runs (id) on delete set null,
  result jsonb,
  code text,
  finished_at timestamptz,
  constraint document_reads_file foreign key (file_id, org_id) references docs.files (id, org_id) on delete cascade,
  constraint document_reads_reading check (reading in ('identity', 'address_proof', 'filing_receipt', 'case_cost')),
  constraint document_reads_status check (status in ('waiting', 'done', 'failed')),
  constraint document_reads_code check (code is null or code ~ '^[a-z0-9_.-]{1,64}$'),
  constraint document_reads_finished check ((status = 'waiting') = (finished_at is null)),
  constraint document_reads_result check ((status = 'done') = (result is not null)),
  constraint document_reads_result_shape check (result is null or jsonb_typeof(result) = 'object')
);
create index document_reads_org_day on ai.document_reads (org_id, requested_at desc);
create index document_reads_waiting on ai.document_reads (requested_at) where status = 'waiting';
create index document_reads_file on ai.document_reads (file_id, org_id);
create index document_reads_requested_by on ai.document_reads (requested_by);
create index document_reads_run on ai.document_reads (run_id);

insert into ops.mark_sources (table_name, state, topic, firm_column, reason) values
  ('ai.document_reads', 'exempt', null, null,
   'the form that asked for a reading reads its own row until it ends; no card follows it');
