-- 0038 · o_papel_timbrado · onejur · 2026-12-11
-- Tabelas, colunas, índices e dados. Função, procedimento, gatilho e política vão nos arquivos que se reaplicam
-- (packages/db/README.md).


-- The firm's letterhead (docs/PLANO.md F1; parity ID-033, IA-062; ONE's 0260, 0266, 0300; the owner of ONE, 2026-11-25:
-- "não é pra inventar, mas sim copiar ... exatamente como o usuário enviou"). The firm sends the Word document or the
-- PDF it already writes on, and OneJur copies its paper: of a PDF, its first two pages with the text of a document
-- taken out; a Word document, its body emptied, made a PDF by LibreOffice beside the worker (the job
-- core.letterhead_convert, on the render lane, keyed by the firm; 3 tries, 10 minutes each). Each page is measured
-- (where its header ends and its footer begins), the first apart; the person sees a page of example written on the
-- paper and confirms it before OneJur writes on it (the line core.letterhead_confirm waits for that). Nothing is drawn
-- again: what the paper prints is the firm's own.
--
--   core.firm_letterheads  the firm's letterhead: the file it sent (purpose letterhead), where its copy stands
--                          (converting, ready, failed with why), the paper OneJur kept (a PDF of purpose
--                          letterhead_paper) with its measure, and who confirmed it. The files in use are held by their
--                          foreign keys; the ones a new letterhead replaces are taken back at once.
create table core.firm_letterheads (
  org_id uuid primary key references core.firms (id) on delete cascade,
  source_file_id uuid not null,
  state text not null default 'converting',
  problem text,
  paper_file_id uuid,
  paper jsonb,
  converted_at timestamptz,
  confirmed_at timestamptz,
  confirmed_by uuid references core.profiles (id) on delete set null,
  updated_by uuid references core.profiles (id) on delete set null,
  updated_at timestamptz not null default now(),
  constraint firm_letterheads_source foreign key (source_file_id, org_id) references docs.files (id, org_id),
  constraint firm_letterheads_paper_file foreign key (paper_file_id, org_id) references docs.files (id, org_id),
  constraint firm_letterheads_state check (state in ('converting', 'ready', 'failed')),
  constraint firm_letterheads_ready check (
    (state = 'ready') = (paper_file_id is not null and paper is not null and converted_at is not null)),
  constraint firm_letterheads_problem check (
    (state = 'failed') = (problem is not null)
    and (problem is null or problem in (
      'source_rejected', 'source_missing', 'type_not_allowed', 'not_pdf', 'not_docx', 'empty', 'refused',
      'unavailable', 'too_heavy'))),
  constraint firm_letterheads_paper check (
    paper is null or (jsonb_typeof(paper) = 'object' and octet_length(paper::text) <= 32768)),
  constraint firm_letterheads_confirmed check (confirmed_at is null or state = 'ready')
);
create index firm_letterheads_source_file on core.firm_letterheads (source_file_id, org_id);
create index firm_letterheads_paper_file on core.firm_letterheads (paper_file_id, org_id);
create index firm_letterheads_confirmed_by on core.firm_letterheads (confirmed_by);
create index firm_letterheads_updated_by on core.firm_letterheads (updated_by);

insert into ops.mark_sources (table_name, state, topic, firm_column, reason) values
  ('core.firm_letterheads', 'marks', 'configuracao', 'org_id', null);

-- What OneJur did by itself: the firm's paper copied and each of its pages measured.
insert into ref.work_kinds (kind, minutes, description) values
  ('core.letterhead_copied', 15, 'Copiou o papel timbrado do escritório e mediu as margens de cada página.');
