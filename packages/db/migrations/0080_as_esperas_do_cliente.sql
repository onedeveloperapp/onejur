-- 0080 · as esperas do cliente · onejur · 2026-12-13
-- Tabelas, colunas, índices e dados. Função, procedimento, gatilho e política vão nos arquivos que se reaplicam
-- (packages/db/README.md).

-- How long a client waits for an answer, and who answered (parity AT-052; docs/PLANO.md F4, msg.waits): a message of
-- the firm is an answer or a notice (msg.messages.reply); a notice is what a work sends on its own (a process notice,
-- a link or a signing link sent when they come due, a meeting's reminder) and answers nobody. A client's wait starts at
-- their oldest message nobody answered, or when OneJur calls a person with nothing unanswered; a conversation has one
-- open at most, OneJur's while OneJur holds the conversation and the team's while a person or the firm's phone does.
-- It ends at the first answer of who holds it: a person's answer ends OneJur's wait too, OneJur's never ends the
-- team's. It is dropped, never counted, when OneJur read it and chose not to answer, when OneJur called a person and
-- was given the conversation back before anybody answered, when the client asked to stop, or when OneJur held it past
-- the 24 hours in which it may write. The simulator's numbers and the conversations with the firm's own people are
-- kept but not counted. The time is the firm's, never a person's, and elapsed for now (D16 waits for the owner).
alter table msg.messages add column reply boolean;

create table msg.waits (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references core.firms (id) on delete cascade,
  conversation_id uuid not null,
  started_at timestamptz not null,
  start_message_id uuid references msg.messages (id) on delete set null,
  cause text not null,
  owner text not null,
  counted boolean not null,
  ended_at timestamptz,
  ended_by text,
  end_message_id uuid references msg.messages (id) on delete set null,
  dropped_at timestamptz,
  dropped_why text,
  created_at timestamptz not null default now(),
  foreign key (conversation_id, org_id) references msg.conversations (id, org_id) on delete cascade,
  constraint waits_cause check (cause in ('message', 'called')),
  constraint waits_owner check (owner in ('onejur', 'team')),
  constraint waits_end check ((ended_at is null) = (ended_by is null)
    and (ended_by is null or ended_by in ('onejur', 'person'))),
  constraint waits_drop check ((dropped_at is null) = (dropped_why is null)
    and (dropped_why is null or dropped_why in ('not_answered', 'given_back', 'stopped', 'window'))),
  constraint waits_one_way check (ended_at is null or dropped_at is null)
);
create unique index waits_open on msg.waits (conversation_id) where ended_at is null and dropped_at is null;
create index waits_org on msg.waits (org_id, started_at desc);
create index waits_start_message on msg.waits (start_message_id);
create index waits_end_message on msg.waits (end_message_id);
create index waits_held_open on msg.waits (started_at) where ended_at is null and dropped_at is null and owner = 'onejur';

insert into ops.mark_sources (table_name, state, topic, firm_column, reason, test_data) values
  ('msg.waits', 'marks', 'conversas', 'org_id', null, true);
