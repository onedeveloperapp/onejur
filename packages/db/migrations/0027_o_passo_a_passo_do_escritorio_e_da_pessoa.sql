-- 0027 · o passo a passo do escritorio e da pessoa · onejur · 2026-12-11
-- Tabelas, colunas, índices e dados. Função, procedimento, gatilho e política vão nos arquivos que se reaplicam
-- (packages/db/README.md).


-- The setups (docs/PLANO.md F1; parity ID-027 to ID-030): what a firm sets up for OneJur to work for it, by who
-- manages it, and what each person leaves ready of their own work. What each step needs is a fact of the database,
-- never a click (ID-028): who signs, where the firm is, how it works and its areas, its team. Each fact owed is a line
-- of ops.attention (opened and closed by private.setup_refresh, in the transaction of the write that changed it, and
-- checked every hour by the kinds' predicates), and core.firm_setup keeps when each step of the firm became done, for
-- the list "Deixe o escritório pronto". Later phases add their steps: the letterhead and the brand (this phase),
-- the profile and the scripts (after F2's executor), the channel (F4), the filing (F6).

-- The areas of law OneJur knows (rule 4: configuration is data), each with what it covers in the words the setup
-- shows and the routing of a new contact reads, and the module that serves it, when one does. The rows are a seed
-- (seeds/ref/law_areas.sql).
create table ref.law_areas (
  key text primary key,
  name text not null,
  covers text not null,
  module_key text references ref.modules (key) on delete restrict,
  position int not null,
  retired_at timestamptz,
  constraint law_areas_key check (key ~ '^[a-z][a-z0-9_]{2,40}$'),
  constraint law_areas_name check (char_length(btrim(name)) between 2 and 80 and name !~ '[[:cntrl:]]'),
  constraint law_areas_covers check (char_length(btrim(covers)) between 2 and 300 and covers !~ '[[:cntrl:]]')
);

-- The areas of each firm: one OneJur knows, or one the firm names that OneJur does not know. A module given to the
-- firm brings its area by itself. An area taken out keeps its row, since its cases go on naming it.
create table core.firm_areas (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references core.firms (id) on delete cascade,
  law_area text references ref.law_areas (key) on delete restrict,
  name text not null,
  -- How it came: a module the firm was given, OneJur's proposal from the firm's lawsuits (F6), or a person.
  source text not null,
  created_by uuid references core.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  removed_at timestamptz,
  removed_by uuid references core.profiles (id) on delete set null,
  constraint firm_areas_source check (source in ('module', 'xray', 'person')),
  constraint firm_areas_name check (char_length(btrim(name)) between 2 and 80 and name !~ '[[:cntrl:]]'),
  constraint firm_areas_removed check (removed_at is null or removed_at >= created_at)
);
create unique index firm_areas_law on core.firm_areas (org_id, law_area)
  where removed_at is null and law_area is not null;
create unique index firm_areas_name_once on core.firm_areas (org_id, lower(btrim(name))) where removed_at is null;
create index firm_areas_org on core.firm_areas (org_id) where removed_at is null;

-- How the firm works, said in the setup's steps "Como trabalha" (answered_at) and "Equipe" (team_answered_at).
create table core.firm_operation (
  org_id uuid primary key references core.firms (id) on delete cascade,
  -- The states it works in.
  states text[] not null default '{}',
  -- How its clients arrive.
  channels text[] not null default '{}',
  -- How many new cases a month, by band.
  monthly_cases text,
  -- When the firm attends: from, to, and whether on Saturdays.
  hours_from time,
  hours_to time,
  saturdays boolean not null default false,
  -- The system it used before OneJur, which leads to the import of its portfolio.
  previous_system text,
  -- Whether OneJur keeps the firm's books (F10 reads it for the menu).
  keeps_finance boolean,
  answered_at timestamptz,
  answered_by uuid references core.profiles (id) on delete set null,
  -- Whether the firm works alone, and whether it has a controladoria (the team's step).
  works_alone boolean,
  controladoria boolean,
  team_answered_at timestamptz,
  team_answered_by uuid references core.profiles (id) on delete set null,
  updated_at timestamptz not null default now(),
  constraint firm_operation_states check (states <@ array['AC', 'AL', 'AM', 'AP', 'BA', 'CE', 'DF', 'ES', 'GO', 'MA',
    'MG', 'MS', 'MT', 'PA', 'PB', 'PE', 'PI', 'PR', 'RJ', 'RN', 'RO', 'RR', 'RS', 'SC', 'SE', 'SP', 'TO']::text[]),
  constraint firm_operation_channels check (
    channels <@ array['indicacao', 'anuncio', 'agencia', 'carteira', 'outro']::text[]),
  constraint firm_operation_monthly check (
    monthly_cases is null or monthly_cases in ('ate_20', 'ate_100', 'ate_500', 'mais_500')),
  constraint firm_operation_hours check (
    (hours_from is null) = (hours_to is null) and (hours_from is null or hours_from < hours_to)),
  constraint firm_operation_system check (
    previous_system is null or previous_system in ('nenhum', 'astrea', 'advbox', 'projuris', 'planilha', 'outro')),
  constraint firm_operation_team check (team_answered_at is not null or (works_alone is null and controladoria is null))
);

-- Who signs what OneJur prepares for the firm (the actions and the pieces): chosen by a partner, or, with none, by who
-- manages the firm account (docs/PLANO.md 1.2). A signer is a member of the firm: the row goes with the membership.
alter table core.memberships add constraint memberships_user_org unique (user_id, org_id);
create table core.firm_signers (
  org_id uuid not null references core.firms (id) on delete cascade,
  user_id uuid not null,
  chosen_by uuid references core.profiles (id) on delete set null,
  chosen_at timestamptz not null default now(),
  primary key (org_id, user_id),
  constraint firm_signers_member foreign key (user_id, org_id)
    references core.memberships (user_id, org_id) on delete cascade
);
create index firm_signers_user on core.firm_signers (user_id);

-- When each step of the firm's setup became done, as the facts say (private.setup_refresh); a step owed again loses
-- its row.
create table core.firm_setup (
  org_id uuid not null references core.firms (id) on delete cascade,
  step text not null,
  done_at timestamptz not null default now(),
  primary key (org_id, step),
  constraint firm_setup_step check (step ~ '^[a-z_]{2,30}$')
);

-- Whether the firm's setup was answered (finished, or set aside for later), and each person's own: until then the
-- setup opens in place of the home.
alter table core.firms add column setup_answered_at timestamptz,
  add column setup_answered_by uuid references core.profiles (id) on delete set null;
alter table core.memberships add column setup_answered_at timestamptz;

insert into ops.mark_sources (table_name, state, topic, firm_column, reason) values
  ('ref.law_areas', 'reference', null, null, null),
  ('core.firm_areas', 'marks', 'configuracao', 'org_id', null),
  ('core.firm_operation', 'marks', 'configuracao', 'org_id', null),
  ('core.firm_signers', 'marks', 'equipe', 'org_id', null),
  ('core.firm_setup', 'marks', 'configuracao', 'org_id', null);

-- The page that answers a kind may name the step of a setup it opens on (/configurar?passo=escritorio).
alter table ref.attention_kinds drop constraint attention_kinds_place;
alter table ref.attention_kinds add constraint attention_kinds_place
  check (place is null or place ~ '^/[a-z0-9/_-]*([?][a-z]+=[a-z0-9_-]+)?$');
