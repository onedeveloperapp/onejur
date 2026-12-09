-- 0002 · o escritório em tudo: perfis, escritórios e filiações · principal · 2026-12-09
-- Tabelas, colunas, índices e dados. Função, procedimento, gatilho e política vão nos arquivos que se reaplicam
-- (packages/db/README.md).

-- The minimal core every firm table hangs on (docs/PLANO.md 4.2): F1 adds the profile's other columns, the firm's
-- configuration (in its own tables, never as columns of firms), invitations and the steps of the setup.

-- The account of the firm (titular, admin, membro) decides the team, the plan, billing and connections; the function
-- decides the work and the approvals (the owner, 2026-10-09 and 2026-10-30).
create type core.firm_role as enum ('owner', 'admin', 'member');
create type core.firm_function as enum ('socio', 'advogado', 'controladoria', 'atendimento');

create table core.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  display_name text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint profiles_display_name_length check (display_name is null or char_length(display_name) <= 120)
);

-- Only who the firm is: its configuration lives in typed tables of its own and in other domains.
create table core.firms (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  created_by uuid references core.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  constraint firms_name_length check (char_length(btrim(name)) between 2 and 120)
);

create table core.memberships (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references core.firms (id) on delete cascade,
  user_id uuid not null references core.profiles (id) on delete cascade,
  role core.firm_role not null default 'member',
  firm_function core.firm_function not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  -- A child that names a membership names its firm too, so it can never point at another firm's.
  constraint memberships_id_org unique (id, org_id)
);
-- A person belongs to one firm at a time (the owner, 2026-10-09), and a firm has one titular.
create unique index memberships_one_firm_per_person on core.memberships (user_id);
create unique index memberships_one_owner_per_firm on core.memberships (org_id) where role = 'owner';
create index memberships_org on core.memberships (org_id);
