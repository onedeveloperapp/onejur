-- 0084 · o modelo feito de um documento · onejur · 2026-12-13
-- Tabelas, colunas, índices e dados. Função, procedimento, gatilho e política vão nos arquivos que se reaplicam
-- (packages/db/README.md).


-- A model of the library made from a document the firm already uses (parity IA-055, IA-056; docs/PLANO.md F5, the
-- kinds of template-imports; the owner of ONE, 2026-11-03: what needs no person, OneJur's AI does). A sócio or an
-- advogado sends a Word document or a PDF (the purpose model_source: at most 20 MB, 30 pages, 20 requests a day of
-- Brasília); the Word document is read by the app, the PDF transcribed by the AI (docs.model_import_transcribe), and
-- the file is forgotten once read. The marking (docs.model_import_mark, on the interactive lane: the person waits with
-- the panel open) refuses with why what cannot be a model, asks only what the firm knows (two rounds at most), and
-- prepares the model from the paragraphs, the rest word for word the firm's (the rule @onejur/rules/modelo-de-documento).
-- Where nothing is left to look at and the firm lets it (the decision model_from_document, auto by default), OneJur
-- saves it by itself, marked prepared; otherwise a sócio or an advogado saves it or not, told why it waited. A request
-- is forgotten 7 days after it was made (docs.model_import_expire); the model it saved stays.
--
--   status   reading (the text is being read), marking (the AI prepares), asking (the firm owes answers), ready (the
--            model waits for a person, with held), saved, refused (with refusal), failed (with failure).
--   rounds   the questions of each round with the firm's answers, as the next marking reads them.
--   proposal the marking's answer as the rule read it; body the model written from it; checks what still looks like
--            the original case.
create table docs.model_imports (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references core.firms (id) on delete cascade,
  file_id uuid,
  source text not null,
  expected text,
  module_key text references ref.modules (key),
  status text not null default 'reading',
  paragraphs jsonb,
  rounds jsonb not null default '[]'::jsonb,
  proposal jsonb,
  body text,
  checks jsonb,
  refusal jsonb,
  failure text,
  held text,
  model_id uuid references docs.models (id) on delete set null,
  requested_by uuid references core.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  expires_at timestamptz not null default now() + interval '7 days',
  unique (id, org_id),
  constraint model_imports_file foreign key (file_id, org_id) references docs.files (id, org_id),
  constraint model_imports_source check (source in ('docx', 'pdf')),
  constraint model_imports_expected check (expected is null or expected in ('peticao', 'peca_processo', 'procuracao',
    'contrato', 'declaracao_residencia', 'declaracao_hipossuficiencia')),
  constraint model_imports_status check (status in ('reading', 'marking', 'asking', 'ready', 'saved', 'refused',
    'failed')),
  constraint model_imports_rounds check (jsonb_typeof(rounds) = 'array' and jsonb_array_length(rounds) <= 3),
  constraint model_imports_paragraphs check (paragraphs is null or jsonb_typeof(paragraphs) = 'array'),
  constraint model_imports_failure check ((status = 'failed') = (failure is not null) and (failure is null or failure in (
    'unreadable', 'empty', 'too_long', 'too_many_pages', 'file_missing', 'file_rejected', 'not_a_model', 'no_provider',
    'answer_unusable', 'gave_up'))),
  constraint model_imports_refusal check ((status = 'refused') = (refusal is not null)),
  constraint model_imports_held check (held is null or (status = 'ready' and held in ('checks', 'notes', 'autonomy',
    'name_in_use', 'library_full'))),
  constraint model_imports_body check (body is null or char_length(body) <= 200000)
);
create index model_imports_org on docs.model_imports (org_id, created_at desc);
create index model_imports_file on docs.model_imports (file_id, org_id);
create index model_imports_model on docs.model_imports (model_id);
create index model_imports_requested_by on docs.model_imports (requested_by);

insert into ops.mark_sources (table_name, state, topic, firm_column, reason, test_data) values
  ('docs.model_imports', 'marks', 'biblioteca', 'org_id', null, true);

insert into ref.work_kinds (kind, minutes, description) values
  ('docs.model_from_document', 20, 'Fez um modelo da biblioteca de um documento do escritório.');
