-- 0032 · o texto novo pelo console e a checagem do executor · onejur · 2026-12-11
-- Tabelas, colunas, índices e dados. Função, procedimento, gatilho e política vão nos arquivos que se reaplicam
-- (packages/db/README.md).


-- F2.4, the second part (docs/PLANO.md 4.7; parity IA-011, IA-029, IA-A02): the operator writes a new text of a task
-- from the console, and runs the executor's check in a firm.
--
--   admin.write_prompt_version   a new version of a task's text: the general one goes into force at once; a module's
--                                becomes the module's text, which reaches the module's work only through the module's
--                                next published version (the owner, 2026-11-11). Refused when its output schema lost a
--                                key a text in force requires (what the code reads), or when production said it holds
--                                no key for the provider (IA-A02). Functions, in their repeatable files.
--   ai.checks                    the executor's check the operator asked for in a firm: the whole path (the version in
--                                force, the model, the cost, the queue of approval) with a fixed phrase and nothing of a
--                                client, run by the job ai.check on the interactive lane, never inside the request. The
--                                row is the truth the job's reconciler reads; the run is ai.runs' (subject ai_check).
create table ai.checks (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references core.firms (id) on delete cascade,
  requested_by uuid references core.profiles (id) on delete set null,
  requested_at timestamptz not null default now(),
  status text not null default 'waiting',
  run_id uuid references ai.runs (id) on delete set null,
  code text,
  finished_at timestamptz,
  constraint checks_status check (status in ('waiting', 'done', 'failed')),
  constraint checks_code check (code is null or code ~ '^[a-z0-9_.-]{1,64}$'),
  constraint checks_finished check ((status = 'waiting') = (finished_at is null))
);
create index checks_waiting on ai.checks (requested_at) where status = 'waiting';
create index checks_requested on ai.checks (requested_at desc);
create index checks_org on ai.checks (org_id);
create index checks_requested_by on ai.checks (requested_by);
create index checks_run on ai.checks (run_id);

insert into ops.mark_sources (table_name, state, topic, firm_column, reason) values
  ('ai.checks', 'exempt', null, null, 'the operator''s console reads it through admin; no firm screen reads it');
