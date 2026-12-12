-- 0063 · as salas da equipe · onejur · 2026-12-12
-- Tabelas, colunas, índices e dados. Função, procedimento, gatilho e política vão nos arquivos que se reaplicam
-- (packages/db/README.md).


-- The team's rooms (docs/PLANO.md F4; parity AT-055): talks of the team away from a client; who manages the firm and
-- the sócios create them, rename them, choose who is in, archive them with why and bring them back; only who is in a
-- room reads and writes in it; an archived room keeps its messages and takes no new ones; whoever leaves the firm
-- leaves its rooms; each person has their own last reading, and an @ tells the person cited.
create table msg.team_rooms (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references core.firms (id) on delete cascade,
  name text not null,
  archived_at timestamptz,
  archive_reason text,
  created_by uuid references core.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, org_id),
  constraint team_rooms_name check (char_length(btrim(name)) between 2 and 60),
  constraint team_rooms_archived check ((archived_at is null) = (archive_reason is null)
    and (archive_reason is null or char_length(archive_reason) between 3 and 300))
);
create index team_rooms_org on msg.team_rooms (org_id, archived_at);
create index team_rooms_created_by on msg.team_rooms (created_by);

create table msg.team_room_members (
  room_id uuid not null,
  org_id uuid not null,
  user_id uuid not null references core.profiles (id) on delete cascade,
  read_until timestamptz,
  added_at timestamptz not null default now(),
  primary key (room_id, user_id),
  foreign key (room_id, org_id) references msg.team_rooms (id, org_id) on delete cascade
);
create index team_room_members_user on msg.team_room_members (user_id, org_id);
create index team_room_members_org on msg.team_room_members (org_id);

create table msg.team_room_messages (
  id uuid primary key default gen_random_uuid(),
  room_id uuid not null,
  org_id uuid not null,
  author uuid references core.profiles (id) on delete set null,
  body text not null,
  mentions uuid[] not null default '{}',
  created_at timestamptz not null default now(),
  foreign key (room_id, org_id) references msg.team_rooms (id, org_id) on delete cascade,
  constraint team_room_messages_body check (char_length(btrim(body)) between 1 and 4000),
  constraint team_room_messages_mentions check (cardinality(mentions) <= 20)
);
create index team_room_messages_room on msg.team_room_messages (room_id, created_at);
create index team_room_messages_org on msg.team_room_messages (org_id);
create index team_room_messages_author on msg.team_room_messages (author);

insert into ops.mark_sources (table_name, state, topic, firm_column, reason, test_data) values
  ('msg.team_rooms', 'marks', 'salas', 'org_id', null, false),
  ('msg.team_room_members', 'marks', 'salas', 'org_id', null, false),
  ('msg.team_room_messages', 'marks', 'salas', 'org_id', null, false);
