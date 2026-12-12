-- 0078 · a mensagem para depois · onejur · 2026-12-12
-- Tabelas, colunas, índices e dados. Função, procedimento, gatilho e política vão nos arquivos que se reaplicam
-- (packages/db/README.md).


-- F4, the message for later (docs/PLANO.md 4.5, line 105; parity AT-050): "Enviar depois" in a conversation keeps a
-- person's message with the instant it goes (today at 18h, tomorrow at 9h, or a day and hour within 30 days), and the
-- job msg.send_scheduled sends it then, under the rules of a message sent by hand at that moment: the 24-hour window,
-- the number connected, SAIR and the author still in the firm. What could not go out waits for its author, with why.
--
--   msg.scheduled_messages   one message for later: its text, its author, its instant, and what came of it (sent, with
--                            the message; not sent, with why; called off by its author; set aside after it failed).
create table msg.scheduled_messages (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null,
  conversation_id uuid not null,
  author uuid references core.profiles (id) on delete set null,
  body text not null,
  send_at timestamptz not null,
  status text not null default 'waiting',
  code text,
  message_id uuid,
  created_at timestamptz not null default now(),
  done_at timestamptz,
  constraint scheduled_conversation foreign key (conversation_id, org_id)
    references msg.conversations (id, org_id) on delete cascade,
  constraint scheduled_body check (char_length(btrim(body)) between 1 and 4096),
  constraint scheduled_status check (status in ('waiting', 'sent', 'failed', 'cancelled', 'dismissed')),
  constraint scheduled_code check ((status = 'failed') = (code is not null) or status = 'dismissed'),
  constraint scheduled_done check ((status = 'waiting') = (done_at is null))
);
create index scheduled_conversation on msg.scheduled_messages (conversation_id, org_id, send_at);
create index scheduled_waiting on msg.scheduled_messages (send_at) where status = 'waiting';
create index scheduled_author on msg.scheduled_messages (author);
create index scheduled_message on msg.scheduled_messages (message_id);

insert into ops.mark_sources (table_name, state, topic, firm_column, reason, test_data) values
  ('msg.scheduled_messages', 'marks', 'conversas', 'org_id', null, false);
