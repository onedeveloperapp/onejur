-- 0144 · artes · onejur-f12 · 2026-12-16
-- Tabelas, colunas, índices e dados. Função, procedimento, gatilho e política vão nos arquivos que se reaplicam
-- (packages/db/README.md).

-- The Artes (docs/PLANO.md F12; parity MK-050 to MK-054; the canvas of the Artes agreed on 2026-12-07; ONE's 0387 and
-- 0389, rewritten as jobs of the render lane). Each piece of the Conteúdo is drawn as images in the firm's brand, five
-- days before its day: a post, a carousel or a story, each slide a JPEG the firm downloads and posts, a carousel also
-- as one PDF (LinkedIn's carousel) and one ZIP of its JPEGs. Only the graphic style: the firm's letter, shapes, colour
-- and logo, no photo and no image made by an AI. OneJur draws in a browser of its own beside the worker (the service
-- render), never the one that files for the lawyers; the preview a person sees is drawn by the same code in their
-- browser.
--
--   mkt.settings.art_theme   the theme of the firm's arts, chosen by who manages the firm's account: claro, escuro or
--                            marca (the firm's colour as the ground, offered only where words read on it); null,
--                            OneJur picks by contrast.
--   mkt.content_arts         each version of a piece's art: what was asked, as it was (the piece's measure and
--                            texts, the firm's colour, theme, logo and name, and their fingerprint, so the same texts
--                            asked again are the same version), and what came of it: pronta (its files), nao_coube
--                            (which slides did not fit and why: OneJur shortens the text and asks again, three rounds,
--                            never a smaller letter), falhou (why). A newer version takes an older one's place
--                            (substituida), and the files no version keeps any more are taken back. No reservation
--                            column: the queue's job (mkt.art_draw, keyed by the version) is the drawing's claim.
--   mkt.content_art_files    the JPEG of each slide of a version, held by its file (a file of the purpose content_art,
--                            kept while a version names it); a slide whose texts and brand did not change keeps the
--                            file of the version before.
alter table mkt.settings
  add column art_theme text,
  add constraint settings_art_theme check (art_theme is null or art_theme in ('claro', 'escuro', 'marca'));

create table mkt.content_arts (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references core.firms (id) on delete cascade,
  piece_id uuid not null,
  version int not null,
  state text not null default 'pedida',
  format text not null,
  ratio text not null,
  title text not null,
  slides jsonb not null,
  color text,
  theme_choice text,
  logo_file_id uuid,
  firm_name text not null,
  basis text not null,
  theme text,
  pdf_file_id uuid,
  zip_file_id uuid,
  slides_over jsonb not null default '[]'::jsonb,
  problem text,
  asked_by uuid references core.profiles (id) on delete set null,
  asked_at timestamptz not null default now(),
  drawn_at timestamptz,
  updated_at timestamptz not null default now(),
  unique (id, org_id),
  unique (piece_id, version),
  foreign key (piece_id, org_id) references mkt.content_pieces (id, org_id) on delete cascade,
  -- A logo the firm replaced is taken back at once: the art keeps what it drew and forgets the logo.
  foreign key (logo_file_id, org_id) references docs.files (id, org_id) on delete set null (logo_file_id),
  foreign key (pdf_file_id, org_id) references docs.files (id, org_id),
  foreign key (zip_file_id, org_id) references docs.files (id, org_id),
  constraint content_arts_version check (version >= 1),
  constraint content_arts_state check (state in ('pedida', 'pronta', 'nao_coube', 'falhou', 'substituida')),
  constraint content_arts_measure check (format in ('post', 'carrossel', 'story') and ratio in ('4:5', '1:1', '9:16')),
  constraint content_arts_title check (char_length(title) between 3 and 140),
  constraint content_arts_slides check (jsonb_typeof(slides) = 'array' and jsonb_array_length(slides) between 1 and 10
    and octet_length(slides::text) <= 16000),
  constraint content_arts_brand check ((color is null or color ~ '^#[0-9a-f]{6}$')
    and (theme_choice is null or theme_choice in ('claro', 'escuro', 'marca'))
    and (theme is null or theme in ('claro', 'escuro', 'marca'))
    and char_length(firm_name) between 1 and 200 and basis ~ '^[0-9a-f]{32}$'),
  constraint content_arts_over check (jsonb_typeof(slides_over) = 'array' and octet_length(slides_over::text) <= 4000),
  constraint content_arts_problem check (problem is null
    or problem in ('renderer', 'store', 'too_large', 'timeout', 'invalid')),
  constraint content_arts_drawn check (state = 'substituida'
    or (state = 'pronta') = (drawn_at is not null and theme is not null)),
  constraint content_arts_files check ((pdf_file_id is null) = (zip_file_id is null))
);
create index content_arts_piece on mkt.content_arts (piece_id, version desc);
create index content_arts_org on mkt.content_arts (org_id, asked_at);
create index content_arts_logo on mkt.content_arts (logo_file_id, org_id) where logo_file_id is not null;
create index content_arts_pdf on mkt.content_arts (pdf_file_id, org_id) where pdf_file_id is not null;
create index content_arts_zip on mkt.content_arts (zip_file_id, org_id) where zip_file_id is not null;
create index content_arts_asked_by on mkt.content_arts (asked_by);
-- The arts asked and not drawn yet (the nets of mkt.art_draw and mkt.art_timeout).
create index content_arts_asked on mkt.content_arts (asked_at) where state = 'pedida';

create table mkt.content_art_files (
  art_id uuid not null,
  org_id uuid not null references core.firms (id) on delete cascade,
  slide smallint not null,
  file_id uuid not null,
  width int not null,
  height int not null,
  bytes bigint not null,
  hash text not null,
  primary key (art_id, slide),
  foreign key (art_id, org_id) references mkt.content_arts (id, org_id) on delete cascade,
  foreign key (file_id, org_id) references docs.files (id, org_id),
  constraint content_art_files_slide check (slide between 1 and 10),
  constraint content_art_files_measure check (width > 0 and height > 0 and bytes > 0 and bytes <= 8388608),
  constraint content_art_files_hash check (hash ~ '^[0-9a-f]{64}$')
);
create index content_art_files_org on mkt.content_art_files (org_id);
create index content_art_files_file on mkt.content_art_files (file_id, org_id);

insert into ops.mark_sources (table_name, state, topic, firm_column, case_column, case_topic, reason, test_data) values
  ('mkt.content_arts', 'marks', 'conteudo', 'org_id', null, null, null, true),
  ('mkt.content_art_files', 'marks', 'conteudo', 'org_id', null, null, null, true);
