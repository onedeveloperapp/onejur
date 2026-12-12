-- 0077 · a resposta sugerida · onejur · 2026-12-12
-- Tabelas, colunas, índices e dados. Função, procedimento, gatilho e política vão nos arquivos que se reaplicam
-- (packages/db/README.md).


-- F4, the suggested answer (docs/PLANO.md 4.5; parity AT-037): "Sugerir" in a conversation asks the firm's AI for the
-- next message from the conversation and the team's notes; the person reads it, changes it and sends it. Nothing goes
-- out by itself.
--
--   msg.suggestions   one suggestion asked by a person in a conversation: what the AI wrote and whether the rules on
--                     advertising flagged it. Read by that person alone; run by the job msg.suggest on the interactive
--                     lane. A person keeps their newest suggestion of each conversation.
--   suggestions_per_hour   the most suggestions a firm asks in an hour.
create table msg.suggestions (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null,
  conversation_id uuid not null,
  user_id uuid not null references core.profiles (id) on delete cascade,
  status text not null default 'waiting',
  body text,
  flagged boolean not null default false,
  code text,
  asked_at timestamptz not null default now(),
  finished_at timestamptz,
  constraint suggestions_conversation foreign key (conversation_id, org_id)
    references msg.conversations (id, org_id) on delete cascade,
  constraint suggestions_status check (status in ('waiting', 'done', 'failed')),
  constraint suggestions_body check ((status = 'done') = (body is not null) and (body is null or char_length(body) <= 1500)),
  constraint suggestions_code check (code is null or code ~ '^[a-z0-9_.-]{1,64}$'),
  constraint suggestions_finished check ((status = 'waiting') = (finished_at is null))
);
create index suggestions_user on msg.suggestions (user_id, conversation_id);
create index suggestions_org on msg.suggestions (org_id, asked_at desc);
create index suggestions_conversation on msg.suggestions (conversation_id, org_id);

insert into ops.mark_sources (table_name, state, topic, firm_column, reason, test_data) values
  ('msg.suggestions', 'exempt', null, null,
   'The field that asked for a suggestion reads its own row until it comes; no card follows it.', false);
