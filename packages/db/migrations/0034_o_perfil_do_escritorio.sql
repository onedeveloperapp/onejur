-- 0034 · o perfil do escritorio · onejur · 2026-12-11
-- Tabelas, colunas, índices e dados. Função, procedimento, gatilho e política vão nos arquivos que se reaplicam
-- (packages/db/README.md).



-- The firm's profile (docs/PLANO.md F1; parity ID-035; ONE's 0272): how the firm speaks to its clients, written by
-- OneJur from what the setup gathered (the firm's name and place, its areas with what each covers, its hours and how
-- its clients arrive, and the firm's site, read once where the person gave its address) and approved by who manages
-- the firm on three example messages, or asked again with their words on what to change. Every message OneJur writes
-- for the firm follows the approved profile (F4 keeps which one each answer used), within the rules that hold for
-- everybody, which the profile never overrides: the database refuses a profile that breaks them
-- (private.personality_problem).
--
--   core.firm_personalities   each version of the profile: a draft, the approved one, or superseded; with its three
--                             examples, the words that asked for it and the run that wrote it.
--   core.personality_writings the writing OneJur owes a firm (waiting), or the one that failed with why: one per firm,
--                             gone once a draft is written. Run by the job core.personality on the interactive lane,
--                             asked by the step "Perfil" or, the first time, by saving how the firm works.
--   core.firm_profile         the address of the firm's site, and when OneJur read it (once).
create table core.firm_personalities (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references core.firms (id) on delete cascade,
  version integer not null,
  profile jsonb not null,
  examples jsonb not null,
  status text not null default 'draft',
  requested_change text,
  run_id uuid references ai.runs (id) on delete set null,
  approved_by uuid references core.profiles (id) on delete set null,
  approved_at timestamptz,
  created_at timestamptz not null default now(),
  constraint firm_personalities_version unique (org_id, version),
  constraint firm_personalities_status check (status in ('draft', 'approved', 'superseded')),
  constraint firm_personalities_shape check (
    jsonb_typeof(profile) = 'object' and octet_length(profile::text) <= 16384
    and jsonb_typeof(examples) = 'array' and octet_length(examples::text) <= 8192),
  constraint firm_personalities_change check (
    requested_change is null or char_length(requested_change) between 2 and 1000),
  -- An approved version says when; a draft was never approved; a superseded one keeps what it had.
  constraint firm_personalities_approved check (
    (status <> 'approved' or approved_at is not null) and (status <> 'draft' or approved_at is null))
);
create unique index firm_personalities_approved_one on core.firm_personalities (org_id) where status = 'approved';
create unique index firm_personalities_draft_one on core.firm_personalities (org_id) where status = 'draft';
create index firm_personalities_run on core.firm_personalities (run_id);
create index firm_personalities_approved_by on core.firm_personalities (approved_by);

create table core.personality_writings (
  org_id uuid primary key references core.firms (id) on delete cascade,
  requested_change text,
  asked_by uuid references core.profiles (id) on delete set null,
  asked_at timestamptz not null default now(),
  status text not null default 'waiting',
  code text,
  finished_at timestamptz,
  constraint personality_writings_status check (status in ('waiting', 'failed')),
  constraint personality_writings_change check (
    requested_change is null or char_length(requested_change) between 2 and 1000),
  constraint personality_writings_code check (code is null or code ~ '^[a-z0-9_.-]{1,64}$'),
  constraint personality_writings_finished check ((status = 'waiting') = (finished_at is null))
);
create index personality_writings_asked_by on core.personality_writings (asked_by);
create index personality_writings_waiting on core.personality_writings (asked_at) where status = 'waiting';

alter table core.firm_profile add column site_url text,
  add column site_read_at timestamptz,
  add constraint firm_profile_site check (
    site_url is null or (char_length(site_url) <= 300 and site_url ~ '^https?://[^[:space:]/]+'));

insert into ops.mark_sources (table_name, state, topic, firm_column, reason) values
  ('core.firm_personalities', 'marks', 'configuracao', 'org_id', null),
  ('core.personality_writings', 'marks', 'configuracao', 'org_id', null);

-- What OneJur did by itself: the profile written for the firm to approve.
insert into ref.work_kinds (kind, minutes, description) values
  ('core.personality_written', 45, 'Escreveu o perfil de como o escritório fala com os clientes, com três exemplos.');

-- A firm that said how it works before this migration is owed its first writing too, asked by nobody: the job's
-- reconciler (worker.reconcile_personality) finds it waiting with no job and enqueues it.
insert into core.personality_writings (org_id)
select o.org_id from core.firm_operation o where o.answered_at is not null;
