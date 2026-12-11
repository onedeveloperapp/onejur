-- 0028 · o executor de ia e o razao de cada execucao · onejur · 2026-12-11
-- Tabelas, colunas, índices e dados. Função, procedimento, gatilho e política vão nos arquivos que se reaplicam
-- (packages/db/README.md).

-- The AI layer's ledger (docs/PLANO.md 4.2 and 4.7; parity IA-001 to IA-009). Every model call of OneJur goes through
-- one executor: it reserves a run (worker.ai_reserve: the version in force, the content key, the firm's quota, the
-- provider's health), calls the provider the version names, and finishes it (worker.ai_finish: the record, the price,
-- the firm's day). Two trips to the ledger per run; the versions, immutable, stay in the worker's memory by their id.
--
--   ai.tasks             a task of the platform as data (rule 4): its name, the lanes it may run in, whether it only
--                        observes (shadow). Written by migrations and seeds, and by the operator.
--   ai.prompt_versions   the instructions of a task, immutable once written (a correction is the next version), with
--                        the provider, the model, the effort and the output cap always named, and one in force per
--                        task and module (module_key null: the general text, valid for every firm).
--   ai.runs              one row per run: the version, the SHA-256 of the input (never the input), the lane, the job
--                        and the case it served, the tokens (cache reads and writes included) and the cost in micros of
--                        a dollar. The answer lives in the domain's row; the run keeps it only until output_until (30
--                        days, D10) or while an approval waits, for a new reservation of the same content to be
--                        answered without paying twice. Not partitioned: kept short by its retention (ai.output_retention
--                        drops the answers; the rows themselves follow the firm and the erasure of a person).
--   ai.spend_days        what each firm spent a day (Brasília), by task and model: the calls, the tokens, the cost and
--                        the calls with no price, written in the same step that closes the run (E6). Replaces the copy
--                        one for one of every run's cost.
--   ai.provider_health   the platform's account at each provider: down since a run was refused by the account (its key,
--                        its credit), up again when ai.provider_check gets an answer. While down, the provider's runs
--                        wait without spending a firm's attempt.

create schema if not exists ai;
revoke all on schema ai from public;
comment on schema ai is 'The AI layer (docs/PLANO.md 4.7): tasks and versions as data, the runs, the spend per day.';

create table ai.tasks (
  key text primary key,
  name text not null,
  lanes text[] not null,
  shadow boolean not null default false,
  active boolean not null default true,
  created_at timestamptz not null default now(),
  constraint tasks_key check (key ~ '^[a-z][a-z_]*([.][a-z][a-z_]*)+$' and char_length(key) <= 60),
  constraint tasks_name check (char_length(btrim(name)) between 2 and 80),
  constraint tasks_lanes check (
    cardinality(lanes) > 0 and lanes <@ array['ai-interactive', 'ai-background', 'ai-batch', 'browser', 'request']
  )
);

create table ai.prompt_versions (
  id uuid primary key default gen_random_uuid(),
  task text not null references ai.tasks (key),
  module_key text references ref.modules (key),
  version int not null,
  provider text not null,
  model text not null,
  effort text,
  max_tokens int not null,
  system_prompt text not null,
  output_schema jsonb not null,
  note text,
  is_active boolean not null default false,
  created_at timestamptz not null default now(),
  constraint prompt_versions_one unique nulls not distinct (task, module_key, version),
  constraint prompt_versions_version check (version > 0),
  constraint prompt_versions_provider check (provider in ('anthropic', 'gemini')),
  constraint prompt_versions_model check (model ~ '^[a-z0-9][a-z0-9.-]{1,60}$'),
  -- The effort is required where the provider has the knob (4.7); Gemini, kept only for D26, has none.
  constraint prompt_versions_effort check (
    (effort is null or effort in ('low', 'medium', 'high', 'xhigh', 'max')) and (provider <> 'anthropic' or effort is not null)
  ),
  constraint prompt_versions_max_tokens check (max_tokens between 16 and 128000),
  constraint prompt_versions_prompt check (char_length(btrim(system_prompt)) > 0),
  constraint prompt_versions_schema check (jsonb_typeof(output_schema) = 'object' and output_schema ->> 'type' = 'object')
);
create unique index prompt_versions_in_force on ai.prompt_versions (task, coalesce(module_key, '')) where is_active;

create table ai.runs (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references core.firms (id) on delete cascade,
  task text not null references ai.tasks (key),
  version_id uuid not null references ai.prompt_versions (id),
  lane text not null,
  job_id bigint,
  case_id uuid,
  subject_type text,
  subject_id text,
  requested_by uuid references core.profiles (id) on delete set null,
  input_hash text not null,
  status text not null default 'running',
  output jsonb,
  output_until timestamptz,
  error_code text,
  model text,
  tokens_in int not null default 0,
  tokens_out int not null default 0,
  cache_read_tokens int not null default 0,
  cache_write_tokens int not null default 0,
  cost_usd_micros bigint not null default 0,
  priced boolean,
  started_at timestamptz not null default now(),
  finished_at timestamptz,
  constraint runs_lane check (lane in ('ai-interactive', 'ai-background', 'ai-batch', 'browser', 'request')),
  constraint runs_subject check (
    (subject_type is null) = (subject_id is null)
    and (subject_type is null or subject_type ~ '^[a-z][a-z_]{0,39}$')
    and (subject_id is null or char_length(subject_id) <= 80)
  ),
  constraint runs_hash check (input_hash ~ '^[0-9a-f]{64}$'),
  constraint runs_status check (status in ('running', 'succeeded', 'failed', 'blocked')),
  constraint runs_finished check ((status = 'running') = (finished_at is null)),
  constraint runs_output check (output is null or (status = 'succeeded' and jsonb_typeof(output) = 'object')),
  constraint runs_error check (error_code is null or error_code ~ '^[a-z0-9_.-]{1,64}$'),
  constraint runs_tokens check (tokens_in >= 0 and tokens_out >= 0 and cache_read_tokens >= 0 and cache_write_tokens >= 0),
  constraint runs_cost check (cost_usd_micros >= 0)
);
-- The content key (4.7): a run that succeeded with it is the answer before any call.
create index runs_content on ai.runs (org_id, task, version_id, input_hash) where status = 'succeeded';
create index runs_org on ai.runs (org_id, started_at desc);
create index runs_running_job on ai.runs (job_id) where status = 'running';
create index runs_output_until on ai.runs (output_until) where output is not null;
create index runs_case on ai.runs (case_id) where case_id is not null;
create index runs_requested_by on ai.runs (requested_by) where requested_by is not null;
create index runs_version on ai.runs (version_id);

create table ai.spend_days (
  org_id uuid not null references core.firms (id) on delete cascade,
  day date not null,
  task text not null references ai.tasks (key),
  model text not null,
  calls int not null default 0,
  unpriced_calls int not null default 0,
  tokens_in bigint not null default 0,
  tokens_out bigint not null default 0,
  cache_read_tokens bigint not null default 0,
  cache_write_tokens bigint not null default 0,
  cost_usd_micros bigint not null default 0,
  primary key (org_id, day, task, model),
  constraint spend_days_counts check (calls >= 0 and unpriced_calls between 0 and calls and cost_usd_micros >= 0)
);
create index spend_days_day on ai.spend_days (day);

create table ai.provider_health (
  provider text primary key,
  down_since timestamptz,
  last_code text,
  checked_at timestamptz,
  constraint provider_health_provider check (provider in ('anthropic', 'gemini')),
  constraint provider_health_code check (last_code is null or last_code ~ '^[a-z0-9_.-]{1,64}$')
);
insert into ai.provider_health (provider) values ('anthropic'), ('gemini');

insert into ops.mark_sources (table_name, state, topic, firm_column, reason) values
  ('ai.tasks', 'reference', null, null, null),
  ('ai.prompt_versions', 'reference', null, null, null),
  ('ai.provider_health', 'reference', null, null, null),
  ('ai.spend_days', 'marks', 'ia', 'org_id', null),
  ('ai.runs', 'exempt', null, null, 'the ledger of every call, which no firm screen reads row by row; what a screen shows moves ai.spend_days or the domain''s own row');

-- A deferral (worker.defer): a job put back to wait for something outside it (the provider down, the month's quota)
-- without spending one of its attempts.
alter table ops.job_runs drop constraint job_runs_outcome;
alter table ops.job_runs add constraint job_runs_outcome
  check (outcome in ('done', 'retry', 'dead', 'lease_expired', 'merged', 'deferred'));

-- A version written for a module names it (the seeds of ai.prompt_versions name the passenger's): the module exists
-- before any seed, as the plan's courtesy did in 0015; the seeds of ref.modules keep its name and state.
insert into ref.modules (key, name) values ('passageiro', 'Direito do Passageiro') on conflict (key) do nothing;
