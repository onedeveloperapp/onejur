-- 0035 · o_roteiro_de_cada_area · onejur · 2026-12-11
-- Tabelas, colunas, índices e dados. Função, procedimento, gatilho e política vão nos arquivos que se reaplicam
-- (packages/db/README.md).


-- The script of each of the firm's own areas (docs/PLANO.md F1; parity ID-036; ONE's 0273): an area the firm works
-- in that no module serves (an area of law OneJur knows, or one the firm named) gets a script of its own, written by
-- OneJur from the area, the firm's profile and what the setup gathered, and published by who manages the firm: how to
-- attend a client of the area (the kinds of case and the triage's questions, each option marked by the firm's
-- criterion), the documents each kind asks, the stages over the common cycle of a case, the work outside the lawsuit,
-- the pieces, the firm's words on fees, doubts and a refusal, the courts and the sensitive data with how long it is
-- kept. Versions as a module's (rule: a module is versioned as data): a draft is corrected in place, published and
-- never edited again (a change is a new version), withdrawn for a defect with why, or discarded by a newer draft.
-- The database refuses a script out of its shape or against the rules for everybody (private.area_script_problem).
--
--   core.area_scripts         each version of an area's script, the firm's alone.
--   core.area_script_writings the writing OneJur owes an area (waiting), or the one that failed with why: one per
--                             area, gone once a draft is written. Run by the job core.area_script on the interactive
--                             lane, asked by OneJur itself once the firm's profile is approved (for each area with
--                             no script, and for an area added later), or by who manages the firm with their words.
create table core.area_scripts (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references core.firms (id) on delete cascade,
  area_id uuid not null references core.firm_areas (id) on delete cascade,
  version integer not null,
  status text not null default 'draft',
  script jsonb not null,
  requested_change text,
  run_id uuid references ai.runs (id) on delete set null,
  edited_by uuid references core.profiles (id) on delete set null,
  edited_at timestamptz,
  published_by uuid references core.profiles (id) on delete set null,
  published_at timestamptz,
  withdrawn_by uuid references core.profiles (id) on delete set null,
  withdrawn_at timestamptz,
  withdraw_reason text,
  created_at timestamptz not null default now(),
  constraint area_scripts_version unique (area_id, version),
  constraint area_scripts_version_positive check (version > 0),
  constraint area_scripts_status check (status in ('draft', 'published', 'withdrawn', 'discarded')),
  constraint area_scripts_shape check (jsonb_typeof(script) = 'object' and octet_length(script::text) <= 65536),
  constraint area_scripts_change check (requested_change is null or char_length(requested_change) between 2 and 1000),
  constraint area_scripts_published check ((status in ('published', 'withdrawn')) = (published_at is not null)),
  constraint area_scripts_withdrawn check (
    (status = 'withdrawn') = (withdrawn_at is not null)
    and (status = 'withdrawn') = (withdraw_reason is not null)
    and (withdraw_reason is null or char_length(btrim(withdraw_reason)) between 3 and 1000))
);
create unique index area_scripts_draft_one on core.area_scripts (area_id) where status = 'draft';
create index area_scripts_published on core.area_scripts (area_id, version desc) where status = 'published';
create index area_scripts_org on core.area_scripts (org_id);
create index area_scripts_run on core.area_scripts (run_id);
create index area_scripts_edited_by on core.area_scripts (edited_by);
create index area_scripts_published_by on core.area_scripts (published_by);
create index area_scripts_withdrawn_by on core.area_scripts (withdrawn_by);

create table core.area_script_writings (
  area_id uuid primary key references core.firm_areas (id) on delete cascade,
  org_id uuid not null references core.firms (id) on delete cascade,
  requested_change text,
  asked_by uuid references core.profiles (id) on delete set null,
  asked_at timestamptz not null default now(),
  status text not null default 'waiting',
  code text,
  finished_at timestamptz,
  constraint area_script_writings_status check (status in ('waiting', 'failed')),
  constraint area_script_writings_change check (
    requested_change is null or char_length(requested_change) between 2 and 1000),
  constraint area_script_writings_code check (code is null or code ~ '^[a-z0-9_.-]{1,64}$'),
  constraint area_script_writings_finished check ((status = 'waiting') = (finished_at is null))
);
create index area_script_writings_org on core.area_script_writings (org_id);
create index area_script_writings_asked_by on core.area_script_writings (asked_by);
create index area_script_writings_waiting on core.area_script_writings (asked_at) where status = 'waiting';

insert into ops.mark_sources (table_name, state, topic, firm_column, reason) values
  ('core.area_scripts', 'marks', 'configuracao', 'org_id', null),
  ('core.area_script_writings', 'marks', 'configuracao', 'org_id', null);

-- What OneJur did by itself: an area's script written for the firm to check and publish.
insert into ref.work_kinds (kind, minutes, description) values
  ('core.area_script_written', 120,
   'Escreveu o roteiro de uma área do escritório: tipos de caso, triagem, documentos, etapas e peças.');

-- A firm whose profile was approved before this migration is owed the first script of each of its own areas, asked
-- by nobody: the job's reconciler (worker.reconcile_area_scripts) finds each writing waiting with no job and
-- enqueues it.
insert into core.area_script_writings (area_id, org_id)
select a.id, a.org_id
from core.firm_areas a
left join ref.law_areas l on l.key = a.law_area
where a.removed_at is null and l.module_key is null
  and exists (select 1 from core.firm_personalities p where p.org_id = a.org_id and p.status = 'approved');
