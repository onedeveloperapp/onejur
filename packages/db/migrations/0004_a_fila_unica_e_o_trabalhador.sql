-- 0004 · a fila única e o trabalhador · principal · 2026-12-09
-- Tabelas, colunas, índices e dados. Função, procedimento, gatilho e política vão nos arquivos que se reaplicam
-- (packages/db/README.md).

-- One queue, one worker (rule 6; docs/PLANO.md 4.2 and 4.5). The domain's own row stays the truth (a message keeps
-- its status, a filing its sending); a job is only the lease, the attempts and the wake-up. A payload carries ids and
-- parameters, never personal data.

create table ops.lanes (
  lane text primary key,
  concurrency int not null,
  enabled boolean not null default true,
  constraint lanes_name check (lane ~ '^[a-z][a-z0-9-]*$'),
  constraint lanes_concurrency check (concurrency between 0 and 64)
);
-- The plan's starting concurrency, to be tuned by measurement.
insert into ops.lanes (lane, concurrency) values
  ('send', 4), ('core', 8), ('ai-interactive', 4), ('ai-background', 3), ('ai-batch', 1),
  ('external', 4), ('browser', 1), ('render', 2), ('maintenance', 1), ('copias', 1);

create table ops.sources (
  source text primary key,
  concurrency int not null default 1,
  per_minute int,
  constraint sources_concurrency check (concurrency between 1 and 64)
);

-- Generated from each domain's work/kinds.ts declarations.
create table ops.job_kinds (
  kind text primary key,
  lane text not null references ops.lanes (lane),
  source text references ops.sources (source),
  module_key text,
  lease_seconds int not null default 60,
  max_attempts int not null default 5,
  backoff_seconds int[] not null default '{10,60,300,1800}',
  per_firm_cap int,
  enabled boolean not null default true,
  constraint job_kinds_name check (kind ~ '^[a-z]+[.][a-z_]+$'),
  constraint job_kinds_lease check (lease_seconds between 5 and 3600),
  constraint job_kinds_attempts check (max_attempts between 1 and 50),
  constraint job_kinds_cap check (per_firm_cap is null or per_firm_cap > 0)
);

create table ops.jobs (
  id bigint generated always as identity primary key,
  kind text not null references ops.job_kinds (kind),
  lane text not null references ops.lanes (lane),
  org_id uuid references core.firms (id) on delete cascade,
  key text not null default '',
  payload jsonb not null default '{}'::jsonb,
  run_at timestamptz not null default now(),
  state text not null default 'queued',
  attempts int not null default 0,
  locked_until timestamptz,
  locked_by text,
  last_error_code text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint jobs_state check (state in ('queued', 'running', 'dead'))
);
-- A second enqueue of a kind and subject does nothing while the first waits; two of one subject never run together.
-- An enqueue while the subject runs makes a new queued row, which waits for the running one to end.
create unique index jobs_one_queued on ops.jobs (kind, key) where state = 'queued';
create unique index jobs_one_running on ops.jobs (kind, key) where state = 'running';
create index jobs_due on ops.jobs (lane, run_at) where state = 'queued';
create index jobs_lease on ops.jobs (locked_until) where state = 'running';
create index jobs_org on ops.jobs (org_id) where org_id is not null;

-- One row per execution that ended, kept for 30 days by the retention kind.
create table ops.job_runs (
  id bigint generated always as identity primary key,
  job_id bigint not null,
  kind text not null,
  lane text not null,
  org_id uuid,
  key text not null,
  attempt int not null,
  outcome text not null,
  error_code text,
  worker text,
  started_at timestamptz,
  finished_at timestamptz not null default now(),
  constraint job_runs_outcome check (outcome in ('done', 'retry', 'dead', 'lease_expired', 'merged'))
);
create index job_runs_finished on ops.job_runs (finished_at);
create index job_runs_kind on ops.job_runs (kind, finished_at desc);

-- The periodic kinds: late means postponed, never lost.
create table ops.schedules (
  kind text primary key references ops.job_kinds (kind),
  cadence interval not null,
  next_run timestamptz not null default now(),
  last_run timestamptz,
  enabled boolean not null default true,
  constraint schedules_cadence check (cadence >= interval '1 minute')
);

-- The beat of each process, written with the tick.
create table ops.worker_beats (
  process text primary key,
  host text,
  commit text,
  lanes text[] not null default '{}',
  at timestamptz not null default now()
);
