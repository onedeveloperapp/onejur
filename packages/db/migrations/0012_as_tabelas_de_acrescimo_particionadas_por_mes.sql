-- 0012 · as tabelas de acréscimo particionadas por mês · principal · 2026-12-09
-- Tabelas, colunas, índices e dados. Função, procedimento, gatilho e política vão nos arquivos que se reaplicam
-- (packages/db/README.md).


-- The append-only tables nothing points to are partitioned by month (docs/PLANO.md 4.2, "declared from the first
-- day, because changing it later costs dear"): the trail of what was done and the record of every run of a job. A
-- month leaves whole, when its retention says so, never row by row; ops.access_events and analytics.usage_events are
-- born partitioned in F1. Months are UTC, and every primary key carries the instant it is partitioned by.

-- Which tables, how many months ahead exist (ops.partitions makes them daily; three ahead survive a long stop of the
-- worker) and how long a month is kept (null: every month, until the owner sets the trail's term, D10).
create table ref.partitions (
  table_name text primary key,
  months_ahead int not null default 3,
  keep interval,
  description text not null,
  constraint partitions_name check (table_name ~ '^[a-z]+[.][a-z_]+$'),
  constraint partitions_ahead check (months_ahead between 2 and 12),
  constraint partitions_keep check (keep is null or keep >= interval '28 days')
);
insert into ops.mark_sources (table_name, state, topic, firm_column, reason) values
  ('ref.partitions', 'reference', null, null, null);

-- ---------- ops.audit_events ----------

alter table ops.audit_events rename to audit_events_flat;
alter index ops.audit_events_pkey rename to audit_events_flat_pkey;
alter index ops.audit_events_org rename to audit_events_flat_org;
alter index ops.audit_events_entity rename to audit_events_flat_entity;

create table ops.audit_events (
  id bigint generated always as identity,
  org_id uuid references core.firms (id) on delete cascade,
  actor_id uuid references core.profiles (id) on delete set null,
  actor_type text not null,
  action text not null references ref.audit_actions (action),
  entity_type text,
  entity_id text,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  constraint audit_events_pkey primary key (id, created_at),
  constraint audit_events_actor_type check (actor_type in ('person', 'support', 'system', 'ai', 'client'))
) partition by range (created_at);
create index audit_events_org on ops.audit_events (org_id, created_at desc);
create index audit_events_entity on ops.audit_events (entity_type, entity_id);

-- ---------- ops.job_runs ----------

alter table ops.job_runs rename to job_runs_flat;
alter index ops.job_runs_pkey rename to job_runs_flat_pkey;
alter index ops.job_runs_finished rename to job_runs_flat_finished;
alter index ops.job_runs_kind rename to job_runs_flat_kind;

create table ops.job_runs (
  id bigint generated always as identity,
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
  constraint job_runs_pkey primary key (id, finished_at),
  constraint job_runs_outcome check (outcome in ('done', 'retry', 'dead', 'lease_expired', 'merged'))
) partition by range (finished_at);
create index job_runs_finished on ops.job_runs (finished_at);
create index job_runs_kind on ops.job_runs (kind, finished_at desc);

-- ---------- The months, the rows, and the old tables gone ----------

-- From the month of the oldest row (UTC) to three months ahead; the daily kind keeps them coming.
do $$
declare
  t record;
  v_month timestamp;
begin
  for t in
    select 'audit_events' as name, (select min(created_at) from ops.audit_events_flat) as oldest
    union all
    select 'job_runs', (select min(finished_at) from ops.job_runs_flat)
  loop
    v_month := date_trunc('month', coalesce(t.oldest, now()) at time zone 'UTC');
    while v_month <= date_trunc('month', now() at time zone 'UTC') + interval '3 months' loop
      execute format('create table ops.%I partition of ops.%I for values from (%L) to (%L)',
        t.name || '_' || to_char(v_month, 'YYYY_MM'), t.name,
        v_month at time zone 'UTC', (v_month + interval '1 month') at time zone 'UTC');
      v_month := v_month + interval '1 month';
    end loop;
  end loop;
end
$$;

insert into ops.audit_events (id, org_id, actor_id, actor_type, action, entity_type, entity_id, metadata, created_at)
overriding system value
select id, org_id, actor_id, actor_type, action, entity_type, entity_id, metadata, created_at from ops.audit_events_flat;
select setval(pg_get_serial_sequence('ops.audit_events', 'id'), (select coalesce(max(id), 0) + 1 from ops.audit_events), false);

insert into ops.job_runs (id, job_id, kind, lane, org_id, key, attempt, outcome, error_code, worker, started_at, finished_at)
overriding system value
select id, job_id, kind, lane, org_id, key, attempt, outcome, error_code, worker, started_at, finished_at from ops.job_runs_flat;
select setval(pg_get_serial_sequence('ops.job_runs', 'id'), (select coalesce(max(id), 0) + 1 from ops.job_runs), false);

-- The trail only grows: its append-only trigger (triggers/ops) refuses a delete, and a drop fires no row trigger.
drop table ops.audit_events_flat;
drop table ops.job_runs_flat;
