-- 0062 · as notas e as respostas prontas · onejur · 2026-12-12
-- Tabelas, colunas, índices e dados. Função, procedimento, gatilho e política vão nos arquivos que se reaplicam
-- (packages/db/README.md).


-- The team's notes in a conversation and the firm's ready answers (docs/PLANO.md F4; parity AT-050, AT-056): a note
-- stays in the conversation, read only by the team and never sent, and whoever it cites is told; a ready answer is the
-- firm's own text, called by its shortcut when writing.
create table msg.notes (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null,
  conversation_id uuid not null,
  author uuid references core.profiles (id) on delete set null,
  body text not null,
  mentions uuid[] not null default '{}',
  created_at timestamptz not null default now(),
  foreign key (conversation_id, org_id) references msg.conversations (id, org_id) on delete cascade,
  constraint notes_body check (char_length(btrim(body)) between 1 and 4000),
  constraint notes_mentions check (cardinality(mentions) <= 20)
);
create index notes_conversation on msg.notes (conversation_id, created_at);
create index notes_org on msg.notes (org_id);
create index notes_author on msg.notes (author);

create table msg.quick_replies (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references core.firms (id) on delete cascade,
  shortcut text not null,
  body text not null,
  created_by uuid references core.profiles (id) on delete set null,
  updated_at timestamptz not null default now(),
  unique (org_id, shortcut),
  constraint quick_replies_shortcut check (shortcut ~ '^[a-z0-9][a-z0-9_-]{1,29}$'),
  constraint quick_replies_body check (char_length(btrim(body)) between 1 and 4096)
);
create index quick_replies_created_by on msg.quick_replies (created_by);

insert into ops.mark_sources (table_name, state, topic, firm_column, reason, test_data) values
  ('msg.notes', 'marks', 'conversas', 'org_id', null, true),
  ('msg.quick_replies', 'marks', 'conversas', 'org_id', null, false);
