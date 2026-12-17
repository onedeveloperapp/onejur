-- 0152 · leitura_dos_honorarios · onejur-simuladores · 2026-12-17
-- Tabelas, colunas, índices e dados. Função, procedimento, gatilho e política vão nos arquivos que se reaplicam
-- (packages/db/README.md).
--
-- The fee terms OneJur reads from the firm's own fee contract (parity FI-042): the firm's default contract model, read
-- by the task financeiro.honorarios.leitura whenever it comes or changes, for a firm that keeps its books in OneJur.
-- One row per firm, its latest reading: the model and the hash of the text it read (a model written again is read
-- again), whether it waits, was read, was no fee contract or failed, and what the reading found, each value checked
-- against the contract's own words by the rule (packages/rules fee-terms-reading) before it is kept: the values in
-- the columns of fin.fee_terms, the fields read and the ones the words did not say, and what the person should check.
-- The reading decides nothing: the setup's step "Assinatura" and the books' terms open on it, and who decides for the
-- firm confirms the terms. Read only through api.fin_money_settings, written only by the database's own functions.
create table fin.fee_terms_readings (
  org_id uuid primary key references core.firms (id) on delete cascade,
  model_id uuid references docs.models (id) on delete set null,
  model_name text,
  model_hash text,
  status text not null default 'waiting',
  code text,
  fees jsonb not null default '{}'::jsonb,
  read_fields text[] not null default '{}',
  dropped_fields text[] not null default '{}',
  note text,
  run_id uuid references ai.runs (id) on delete set null,
  asked_by uuid references core.profiles (id) on delete set null,
  asked_at timestamptz not null default now(),
  finished_at timestamptz,
  constraint fee_terms_readings_status check (status in ('waiting', 'read', 'not_contract', 'failed')),
  constraint fee_terms_readings_code check (code is null or code ~ '^[a-z0-9_.-]{1,64}$'),
  constraint fee_terms_readings_finished check ((status = 'waiting') = (finished_at is null)),
  constraint fee_terms_readings_fees check (jsonb_typeof(fees) = 'object'),
  constraint fee_terms_readings_note check (note is null or char_length(note) <= 400),
  constraint fee_terms_readings_name check (model_name is null or char_length(model_name) <= 120),
  constraint fee_terms_readings_hash check (model_hash is null or model_hash ~ '^[0-9a-f]{32}$')
);
create index fee_terms_readings_model on fin.fee_terms_readings (model_id);
create index fee_terms_readings_run on fin.fee_terms_readings (run_id);
create index fee_terms_readings_asked_by on fin.fee_terms_readings (asked_by);
create index fee_terms_readings_waiting on fin.fee_terms_readings (asked_at) where status = 'waiting';

insert into ops.mark_sources (table_name, state, topic, firm_column, case_column, case_topic, reason, test_data) values
  ('fin.fee_terms_readings', 'marks', 'financeiro', 'org_id', null, null, null, false);
