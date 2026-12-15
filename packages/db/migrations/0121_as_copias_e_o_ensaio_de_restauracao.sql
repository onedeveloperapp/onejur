-- 0121 · as copias e o ensaio de restauracao · onejur · 2026-12-15
-- Tabelas, colunas, índices e dados. Função, procedimento, gatilho e política vão nos arquivos que se reaplicam
-- (packages/db/README.md).

-- The copies outside the vendor and the monthly drill (docs/PLANO.md E14, 4.5 and 4.8, F9; parity OP-033, OP-034,
-- OP-A12, PL-018, PL-019, PL-A08), made by the `copias` process on the VPS, the only one with the `postgres` login,
-- the Storage S3 key, the outside bucket's key and the drill's private key (copias.env). Ids, sizes, hashes, codes
-- and counts, never a person's data.
--
--   ops.backup_runs     each copy made: the nightly pg_dump (kind dump), encrypted to two public keys before it
--                       touches a disk, one object a night in the bucket outside the vendor, and the nightly sync of the
--                       firms' files (kind files), with its counts; the place and the object of a dump, its size and
--                       sha256, the tables it holds and their sizes as the catalog estimated them, and when the object
--                       left the bucket (ref.settings backup_keep_nights, 30).
--   ops.restore_drills  the monthly drill: which dump was restored in a Postgres of its own, in memory or on a
--                       temporary disk, how many tables came back, the isolation between two firms, the erasures
--                       replayed before any read, and the code of its report.
--   ops.file_sync       what the sync keeps outside: one row per file of a firm copied, until the file leaves and its
--                       copy is removed (an erasure reaches the copy).
--   ops.erasure_lines   each erasure of a person or of an account, one line of ids and instant, written in the
--                       erasure's own transaction and appended outside by the queue (ops.erasure_log), so a restore
--                       made from an older copy erases again what that copy still holds. No foreign key on purpose: a
--                       line outlives the firm it erased.

create table ops.backup_runs (
  id bigint generated always as identity primary key,
  kind text not null,
  state text not null default 'running',
  job_id bigint,
  asked_by uuid references core.profiles (id) on delete set null,
  started_at timestamptz not null default now(),
  finished_at timestamptz,
  bytes bigint,
  sha256 text,
  place text,
  object_key text,
  tables int,
  census jsonb,
  counts jsonb not null default '{}'::jsonb,
  error_code text,
  removed_at timestamptz,
  constraint backup_runs_kind check (kind in ('dump', 'files')),
  constraint backup_runs_state check (state in ('running', 'done', 'failed')),
  constraint backup_runs_finished check ((state = 'running') = (finished_at is null)),
  constraint backup_runs_failed check ((state = 'failed') = (error_code is not null)),
  constraint backup_runs_code check (error_code is null or error_code ~ '^[A-Za-z0-9_.-]{1,64}$'),
  constraint backup_runs_sha check (sha256 is null or sha256 ~ '^[0-9a-f]{64}$'),
  constraint backup_runs_bytes check (bytes is null or bytes >= 0),
  constraint backup_runs_dump check (kind <> 'dump' or state <> 'done' or (object_key is not null and sha256 is not null
    and bytes is not null and place is not null)),
  constraint backup_runs_census check (census is null or jsonb_typeof(census) = 'object'),
  constraint backup_runs_counts check (jsonb_typeof(counts) = 'object')
);
create index backup_runs_latest on ops.backup_runs (kind, started_at desc);
create index backup_runs_kept on ops.backup_runs (started_at) where kind = 'dump' and state = 'done' and removed_at is null;
create index backup_runs_asked_by on ops.backup_runs (asked_by);

create table ops.restore_drills (
  id bigint generated always as identity primary key,
  run_id bigint references ops.backup_runs (id) on delete set null,
  job_id bigint,
  state text not null default 'running',
  started_at timestamptz not null default now(),
  finished_at timestamptz,
  dump_at timestamptz,
  storage text,
  tables_expected int,
  tables_restored int,
  restore_errors int,
  isolation jsonb,
  erasures_replayed int,
  report_code text,
  constraint restore_drills_state check (state in ('running', 'passed', 'failed')),
  constraint restore_drills_finished check ((state = 'running') = (finished_at is null)),
  constraint restore_drills_report check ((state = 'running') = (report_code is null)),
  constraint restore_drills_code check (report_code is null or report_code ~ '^[A-Za-z0-9_.-]{1,64}$'),
  constraint restore_drills_storage check (storage is null or storage in ('memory', 'disk')),
  constraint restore_drills_isolation check (isolation is null or jsonb_typeof(isolation) = 'object')
);
create index restore_drills_latest on ops.restore_drills (started_at desc);
create index restore_drills_run on ops.restore_drills (run_id);

create table ops.file_sync (
  file_id uuid primary key,
  bucket text not null,
  path text not null,
  object_key text not null,
  bytes bigint not null,
  run_id bigint references ops.backup_runs (id) on delete set null,
  copied_at timestamptz not null default now(),
  removed_at timestamptz,
  constraint file_sync_bytes check (bytes >= 0)
);
create index file_sync_kept on ops.file_sync (file_id) where removed_at is null;
create index file_sync_removed on ops.file_sync (removed_at) where removed_at is not null;
create index file_sync_run on ops.file_sync (run_id);

create table ops.erasure_lines (
  id bigint generated always as identity primary key,
  kind text not null,
  firm uuid,
  subject uuid,
  done_at timestamptz not null default now(),
  logged_at timestamptz,
  object_key text,
  constraint erasure_lines_kind check (kind in ('person', 'account', 'firm')),
  constraint erasure_lines_subject check ((kind = 'firm') = (subject is null)),
  constraint erasure_lines_firm check (kind = 'account' or firm is not null),
  constraint erasure_lines_logged check ((logged_at is null) = (object_key is null))
);
create index erasure_lines_waiting on ops.erasure_lines (id) where logged_at is null;
create index erasure_lines_logged on ops.erasure_lines (logged_at) where logged_at is not null;

insert into ops.mark_sources (table_name, state, topic, firm_column, case_column, case_topic, reason, test_data) values
  ('ops.backup_runs', 'exempt', null, null, null, null, 'The platform''s copies: read by the operator''s console.', false),
  ('ops.restore_drills', 'exempt', null, null, null, null, 'The monthly drill: read by the operator''s console.', false),
  ('ops.file_sync', 'exempt', null, null, null, null, 'What the copy outside holds: read by the copies'' process.', false),
  ('ops.erasure_lines', 'exempt', null, null, null, null, 'The erasures for the copy outside: ids and instants only.', false);

-- The copies' kinds, before the generated seed writes the rest of their declaration (apps/web/src/domains/copias/work
-- /kinds.ts): their schedules start off, at an hour of no use in Brasília (03:00 the dump, 03:40 the files, the drill
-- on the 2nd of each month at 04:30), and the copies' process turns them on when it starts (worker.copias_started), so
-- an environment with no copies' service never alerts that its copies are late.
insert into ops.job_kinds (kind, lane, trigger, lease_seconds, max_attempts, backoff_seconds) values
  ('ops.dump', 'copias', 'P', 3600, 2, '{1800}'),
  ('ops.files_sync', 'copias', 'P', 3600, 2, '{1800}'),
  ('ops.restore_drill', 'copias', 'P', 3600, 1, '{3600}'),
  ('ops.erasure_log', 'copias', 'E', 120, 8, '{60,300,900,3600}')
on conflict (kind) do nothing;
insert into ops.schedules (kind, cadence, next_run, enabled) values
  ('ops.dump', interval '1 day',
    (date_trunc('day', now() at time zone 'America/Sao_Paulo') + interval '1 day 3 hours') at time zone 'America/Sao_Paulo',
    false),
  ('ops.files_sync', interval '1 day',
    (date_trunc('day', now() at time zone 'America/Sao_Paulo') + interval '1 day 3 hours 40 minutes')
      at time zone 'America/Sao_Paulo',
    false),
  ('ops.restore_drill', interval '1 month',
    (date_trunc('month', now() at time zone 'America/Sao_Paulo') + interval '1 month 1 day 4 hours 30 minutes')
      at time zone 'America/Sao_Paulo',
    false)
on conflict (kind) do nothing;
