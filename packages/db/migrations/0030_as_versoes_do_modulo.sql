-- 0030 · as versoes do modulo · onejur · 2026-12-11
-- Tabelas, colunas, índices e dados. Função, procedimento, gatilho e política vão nos arquivos que se reaplicam
-- (packages/db/README.md).

-- The module versioned as data (docs/PLANO.md 4.2 and 6, F2.3; parity IA-025 to IA-028, IA-030, IA-031; the owner,
-- 2026-11-11). What a module's work reads (the documents by problem, the version of each AI task the module names,
-- the platform's piece models) is a version of the module that only the operator publishes and nobody edits once
-- published: a change is a new version. Each case keeps the version it was opened under (its module_version_id,
-- stamped by private.stamp_module_version when F3 makes the cases), a new case takes the latest published, and a
-- version withdrawn for a defect sends its cases to the latest published.
--
--   ref.modules.version_tasks  the AI tasks a module's version pins (the passenger module's 14, seeded with the
--                              module); a task no module names always reads its general text in force.
--   ref.module_versions        draft, published or withdrawn, with the manifest prepared from what is in force
--                              (private.module_snapshot): documents and pieces, which F3 and F5 fill, and prompts, the
--                              id of the version of each task the module names (its own text when one was written for
--                              it, else the general one). One draft per module; read and written by the operator
--                              alone, through admin. Version 1 of the passenger module comes with F13 (E15).
alter table ref.modules add column version_tasks text[] not null default '{}';

create table ref.module_versions (
  id uuid primary key default gen_random_uuid(),
  module_key text not null references ref.modules (key),
  version int not null,
  status text not null default 'draft',
  manifest jsonb not null,
  note text not null,
  withdraw_reason text,
  created_by uuid references core.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  published_by uuid references core.profiles (id) on delete set null,
  published_at timestamptz,
  withdrawn_by uuid references core.profiles (id) on delete set null,
  withdrawn_at timestamptz,
  constraint module_versions_one unique (module_key, version),
  constraint module_versions_version check (version > 0),
  constraint module_versions_status check (status in ('draft', 'published', 'withdrawn')),
  constraint module_versions_manifest check (
    jsonb_typeof(manifest) = 'object'
    and jsonb_typeof(manifest -> 'documents') = 'object'
    and jsonb_typeof(manifest -> 'prompts') = 'object'
    and jsonb_typeof(manifest -> 'pieces') = 'object'
  ),
  constraint module_versions_note check (char_length(btrim(note)) between 3 and 1000),
  constraint module_versions_published check ((status = 'draft') = (published_at is null)),
  constraint module_versions_withdrawn check (
    (status = 'withdrawn') = (withdrawn_at is not null)
    and (status = 'withdrawn') = (withdraw_reason is not null)
    and (withdraw_reason is null or char_length(btrim(withdraw_reason)) between 3 and 1000)
  )
);
create unique index module_versions_draft on ref.module_versions (module_key) where status = 'draft';
create index module_versions_published on ref.module_versions (module_key, version desc) where status = 'published';
create index module_versions_created_by on ref.module_versions (created_by);
create index module_versions_published_by on ref.module_versions (published_by);
create index module_versions_withdrawn_by on ref.module_versions (withdrawn_by);

insert into ops.mark_sources (table_name, state, topic, firm_column, reason) values
  ('ref.module_versions', 'reference', null, null, null);
