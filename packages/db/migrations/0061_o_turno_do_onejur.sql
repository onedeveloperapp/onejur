-- 0061 · o turno do onejur · onejur · 2026-12-12
-- Tabelas, colunas, índices e dados. Função, procedimento, gatilho e política vão nos arquivos que se reaplicam
-- (packages/db/README.md).


-- OneJur's turn in a conversation (docs/PLANO.md F4; parity AT-019, AT-020, AT-021, AT-027): what a turn read up to,
-- how many turns it took, the path the conversation is on (a new contact routed by its subject, a client with a case,
-- or waiting for the team), since when and why it waits for a person of the firm, and OneJur's answer that waits for a
-- person to press "Enviar" when the firm wants it checked or the rules on advertising flag it.
create table msg.conversation_flow (
  conversation_id uuid primary key,
  org_id uuid not null,
  seen_until timestamptz,
  turns int not null default 0,
  last_turn_at timestamptz,
  path text,
  waits_team_since timestamptz,
  waits_reason text,
  draft text,
  draft_at timestamptz,
  draft_why text,
  updated_at timestamptz not null default now(),
  foreign key (conversation_id, org_id) references msg.conversations (id, org_id) on delete cascade,
  constraint flow_path check (path is null or path in ('new', 'case', 'team')),
  constraint flow_turns check (turns >= 0),
  constraint flow_waits check ((waits_team_since is null) = (waits_reason is null)
    and (waits_reason is null or char_length(waits_reason) between 1 and 300)),
  constraint flow_draft check ((draft is null) = (draft_at is null) and (draft is null or char_length(draft) <= 4096)
    and (draft_why is null or draft_why in ('approval', 'publicity')))
);
create index flow_org on msg.conversation_flow (org_id);
create index flow_waits on msg.conversation_flow (org_id, waits_team_since) where waits_team_since is not null;

insert into ops.mark_sources (table_name, state, topic, firm_column, reason, test_data) values
  ('msg.conversation_flow', 'marks', 'conversas', 'org_id', null, false);
