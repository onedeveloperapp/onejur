-- 0083 · os modelos da biblioteca · onejur · 2026-12-13
-- Tabelas, colunas, índices e dados. Função, procedimento, gatilho e política vão nos arquivos que se reaplicam
-- (packages/db/README.md).


-- The models of the library (parity IA-053, IA-054, IA-059; docs/PLANO.md F5). What a model writes is one of six
-- documents (the rule @onejur/rules/modelos names them and the marks each takes; the command that saves a model checks
-- the marks, and the database keeps only the form):
--
--   ref.piece_kinds  the kinds of a piece of a lawsuit in course (a réplica, a recurso, ...), general: the act each is
--                    in the juizado and in the vara cível, the publication's actions and the step of the amounts that
--                    ask for it, which F6 reads.
--   ref.models       the platform's models, the operator's, general first: a module's carry its key and reach only a
--                    firm that has the module, once a person chose it; "Versão provisória" until the curator reviews
--                    them (D23). A model of a piece of the process carries how OneJur writes that piece for the module.
--                    A module's live models enter the manifest of its version (private.module_snapshot).
--   docs.models      the firm's, at most library_max_models, written by a sócio or an advogado (or by OneJur from a
--                    document of the firm's, F5 later, marked prepared): for a use, which is the document,
--                    the kind of lawsuit, the kind of piece, the area or the module (and its problem), one of them the
--                    default of the use, the one OneJur writes from.
create table ref.piece_kinds (
  key text primary key,
  name text not null,
  position int not null,
  act_comum text,
  act_juizado text,
  from_actions text[] not null default '{}',
  from_amount_step text,
  retired_at timestamptz,
  constraint piece_kinds_key check (key ~ '^[a-z][a-z0-9_]{2,40}$'),
  constraint piece_kinds_name check (char_length(btrim(name)) between 2 and 80 and name !~ '[[:cntrl:]]')
);

create table ref.models (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  document text not null,
  proceeding_kind text,
  piece_kind text references ref.piece_kinds (key),
  module_key text references ref.modules (key),
  body text not null,
  instructions text,
  provisional boolean not null default true,
  is_default boolean not null default false,
  position int not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  retired_at timestamptz,
  constraint ref_models_document check (document in ('peticao', 'peca_processo', 'procuracao', 'contrato',
    'declaracao_residencia', 'declaracao_hipossuficiencia')),
  constraint ref_models_name check (char_length(btrim(name)) between 2 and 120 and name !~ '[[:cntrl:]]'),
  constraint ref_models_body check (char_length(btrim(body)) >= 20 and char_length(body) <= 200000),
  constraint ref_models_kind check (proceeding_kind is null
    or (proceeding_kind in ('juizado', 'comum') and document in ('peticao', 'peca_processo'))),
  constraint ref_models_piece check ((document = 'peca_processo') = (piece_kind is not null)),
  constraint ref_models_instructions check (instructions is null or char_length(instructions) <= 4000)
);
create unique index ref_models_default on ref.models (document, coalesce(proceeding_kind, ''), coalesce(piece_kind, ''),
  coalesce(module_key, '')) where is_default and retired_at is null;
create index ref_models_module on ref.models (module_key);
create index ref_models_piece on ref.models (piece_kind);

create table docs.models (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references core.firms (id) on delete cascade,
  name text not null,
  document text not null,
  proceeding_kind text,
  piece_kind text references ref.piece_kinds (key),
  area_id uuid references core.firm_areas (id) on delete restrict,
  module_key text references ref.modules (key),
  problem text,
  body text not null,
  is_default boolean not null default false,
  prepared boolean not null default false,
  from_platform uuid references ref.models (id) on delete set null,
  created_by uuid references core.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_by uuid references core.profiles (id) on delete set null,
  updated_at timestamptz not null default now(),
  unique (id, org_id),
  constraint models_document check (document in ('peticao', 'peca_processo', 'procuracao', 'contrato',
    'declaracao_residencia', 'declaracao_hipossuficiencia')),
  constraint models_name check (char_length(btrim(name)) between 2 and 120 and name !~ '[[:cntrl:]]'),
  constraint models_body check (char_length(btrim(body)) >= 20 and char_length(body) <= 200000),
  constraint models_kind check (proceeding_kind is null
    or (proceeding_kind in ('juizado', 'comum') and document in ('peticao', 'peca_processo'))),
  constraint models_piece check ((document = 'peca_processo') = (piece_kind is not null)),
  -- Only a petition is written for an area or a module's problem; an area of a module is the module itself.
  constraint models_area check (area_id is null or (document = 'peticao' and module_key is null)),
  constraint models_problem check (problem is null or (document = 'peticao' and module_key = 'passageiro'
    and problem in ('delay', 'cancellation', 'overbooking', 'missed_connection', 'downgrade', 'baggage_lost',
                    'baggage_damaged', 'baggage_delayed', 'other')))
);
create unique index models_name_once on docs.models (org_id, lower(btrim(name)));
create unique index models_default on docs.models (org_id, document, coalesce(proceeding_kind, ''),
  coalesce(piece_kind, ''), coalesce(area_id::text, ''), coalesce(module_key, ''), coalesce(problem, ''))
  where is_default;
create index models_piece on docs.models (piece_kind);
create index models_area on docs.models (area_id);
create index models_module on docs.models (module_key);
create index models_platform on docs.models (from_platform);
create index models_created_by on docs.models (created_by);
create index models_updated_by on docs.models (updated_by);

insert into ops.mark_sources (table_name, state, topic, firm_column, reason, test_data) values
  ('ref.piece_kinds', 'reference', null, null, null, false),
  ('ref.models', 'reference', null, null, null, false),
  ('docs.models', 'marks', 'biblioteca', 'org_id', null, true);
