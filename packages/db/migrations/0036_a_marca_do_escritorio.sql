-- 0036 · a_marca_do_escritorio · onejur · 2026-12-11
-- Tabelas, colunas, índices e dados. Função, procedimento, gatilho e política vão nos arquivos que se reaplicam
-- (packages/db/README.md).


-- The firm's brand (docs/PLANO.md F1; parity ID-032; ONE's 0258): the logo the firm already uses and its main colour.
-- The person sends the logo in the setup's step "O escritório" or in Dados do escritório; the browser makes it a PNG
-- that fits 800 by 400 and reads its main colour by the rule marca-v1 of @onejur/documents/brand, and the worker's
-- measure checks the PNG's size before the file is kept. The colour is OneJur's reading, which may err: the person
-- chooses another or gives the choice back to the logo. The logged area keeps the product's palette (rule 9); the logo
-- and the colour go on what a client sees (ID-034). A firm with no logo is shown by its name: the logo is offered,
-- never owed.
--
--   ref.file_purposes   gains the largest image a purpose takes (null: any image, or none).
--   docs.files          gains the measured width and height of an image.
--   core.firm_brands    the firm's logo (a file of the firm, of the purpose brand) and its colour, with where the
--                       colour came from. The logo in use is held by its foreign key, so the take-back of an upload
--                       never removes it; the one it replaces is taken back at once.
alter table ref.file_purposes
  add column max_width integer,
  add column max_height integer,
  add constraint file_purposes_image check (
    (max_width is null) = (max_height is null) and (max_width is null or (max_width > 0 and max_height > 0)));

alter table docs.files
  add column width integer,
  add column height integer,
  add constraint files_image check ((width is null) = (height is null) and (width is null or (width > 0 and height > 0)));

create table core.firm_brands (
  org_id uuid primary key references core.firms (id) on delete cascade,
  logo_file_id uuid,
  logo_color text,
  color text,
  color_from text,
  rule text not null default 'marca-v1',
  updated_by uuid references core.profiles (id) on delete set null,
  updated_at timestamptz not null default now(),
  constraint firm_brands_logo foreign key (logo_file_id, org_id) references docs.files (id, org_id),
  constraint firm_brands_color check (color is null or color ~ '^#[0-9a-f]{6}$'),
  constraint firm_brands_logo_color check (logo_color is null or logo_color ~ '^#[0-9a-f]{6}$'),
  constraint firm_brands_color_from check (
    (color is null) = (color_from is null) and (color_from is null or color_from in ('logo', 'person'))),
  constraint firm_brands_from_logo check (color_from is distinct from 'logo' or color = logo_color),
  constraint firm_brands_logo_read check (logo_file_id is not null or logo_color is null),
  constraint firm_brands_rule check (rule ~ '^[a-z0-9.-]{1,32}$')
);
create index firm_brands_logo_file on core.firm_brands (logo_file_id, org_id);
create index firm_brands_updated_by on core.firm_brands (updated_by);

insert into ops.mark_sources (table_name, state, topic, firm_column, reason) values
  ('core.firm_brands', 'marks', 'configuracao', 'org_id', null);

-- What OneJur did by itself: the logo made a PNG that fits and its main colour read by the rule.
insert into ref.work_kinds (kind, minutes, description) values
  ('core.logo_color_read', 5, 'Preparou o logo do escritório e leu a sua cor principal.');
