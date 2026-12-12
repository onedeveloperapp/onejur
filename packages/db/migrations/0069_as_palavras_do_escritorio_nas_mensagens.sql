-- 0069 · as palavras do escritorio nas mensagens · onejur · 2026-12-12
-- Tabelas, colunas, índices e dados. Função, procedimento, gatilho e política vão nos arquivos que se reaplicam
-- (packages/db/README.md).

-- The messages OneJur writes as free text that a firm may write in its own words (parity AT-026): each by its key, the
-- moment it belongs to, the values it must carry and the ones it may, and its most length; the platform's own text is
-- the catalog's (the example the firm starts from). A module's messages join with their module (F13).
create table msg.platform_messages (
  key text primary key,
  moment text not null,
  position int not null,
  required text[] not null default '{}',
  allowed text[] not null default '{}',
  max_len int not null default 700,
  module_key text references ref.modules (key) on delete restrict,
  constraint platform_messages_key check (key ~ '^[a-z][a-z_]{2,40}$'),
  constraint platform_messages_moment check (moment in ('primeiro_contato', 'caso_aberto', 'duvidas')),
  constraint platform_messages_len check (max_len between 40 and 1000)
);

insert into msg.platform_messages (key, moment, position, required, allowed, max_len) values
  ('greeting', 'primeiro_contato', 10, '{who}', '{who}', 500),
  ('called_person', 'primeiro_contato', 20, '{}', '{}', 300),
  ('colleague_referral', 'primeiro_contato', 30, '{name,contact}', '{area,name,oab,city,contact}', 500),
  ('case_opened', 'caso_aberto', 40, '{}', '{}', 300),
  ('link_steps', 'caso_aberto', 50, '{}', '{}', 300),
  ('not_now', 'duvidas', 60, '{}', '{}', 300);

-- A firm's own text of a message, versioned and never rewritten: a new version replaces it, and one with no text goes
-- back to the platform's.
create table msg.firm_messages (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references core.firms (id) on delete cascade,
  key text not null references msg.platform_messages (key) on delete restrict,
  version int not null,
  body text,
  created_by uuid references core.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  unique (org_id, key, version),
  constraint firm_messages_version check (version > 0),
  constraint firm_messages_body check (body is null or char_length(btrim(body)) between 2 and 1000)
);
create index firm_messages_org on msg.firm_messages (org_id, key, version desc);
create index firm_messages_created_by on msg.firm_messages (created_by);

insert into ops.mark_sources (table_name, state, topic, firm_column, reason, test_data) values
  ('msg.platform_messages', 'reference', null, null, null, false),
  ('msg.firm_messages', 'marks', 'conversas', 'org_id', null, false);
