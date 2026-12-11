-- 0047 · os documentos do roteiro de uma area · onejur · 2026-12-11
-- Tabelas, colunas, índices e dados. Função, procedimento, gatilho e política vão nos arquivos que se reaplicam
-- (packages/db/README.md).


-- The documents a firm sends for an area's script (docs/PLANO.md F1; parity ID-036; ONE's 0273: "up to three
-- documents, purpose area_script"). Who manages the firm account sends up to three of the firm's own papers of an
-- area (a petition, a fee contract, a power of attorney, a checklist), in PDF, Word or a photo, and OneJur writes the
-- area's script again reading them with everything else it knows. They serve that writing only: once the script is
-- written, or the writing fails for good, they are taken back at once, and any not used within three days is taken
-- back by its purpose.
--
--   core.area_script_papers  the papers waiting for an area's writing: at most three per area (api.add_area_script_papers).
create table core.area_script_papers (
  area_id uuid not null references core.firm_areas (id) on delete cascade,
  file_id uuid not null references docs.files (id) on delete cascade,
  org_id uuid not null references core.firms (id) on delete cascade,
  added_by uuid references core.profiles (id) on delete set null,
  added_at timestamptz not null default now(),
  primary key (area_id, file_id)
);
create index area_script_papers_file on core.area_script_papers (file_id);
create index area_script_papers_org on core.area_script_papers (org_id);
create index area_script_papers_added_by on core.area_script_papers (added_by);

insert into ops.mark_sources (table_name, state, topic, firm_column, reason) values
  ('core.area_script_papers', 'marks', 'configuracao', 'org_id', null);

insert into ref.file_purposes (purpose, people, max_bytes, mimes, take_back_hours, description) values
  ('area_script', true, 10485760, array['application/pdf', 'image/jpeg', 'image/png', 'image/webp',
   'application/vnd.openxmlformats-officedocument.wordprocessingml.document'], 72,
   'Um documento do escritório que o OneJur lê para escrever o roteiro de uma área.')
on conflict (purpose) do nothing;
