-- 0074 · a conferencia dos dados na conversa · onejur · 2026-12-12
-- Tabelas, colunas, índices e dados. Função, procedimento, gatilho e política vão nos arquivos que se reaplicam
-- (packages/db/README.md).

-- The check of a client's data in the conversation (parity AT-042): where it stands (msg.conversation_flow.chat_step:
-- the step and, while correcting, the field), and when the client confirmed their record (core.people.data_checked_at).
alter table msg.conversation_flow add column chat_step jsonb;
alter table msg.conversation_flow add constraint flow_chat_step check (chat_step is null or jsonb_typeof(chat_step) = 'object');
alter table core.people add column data_checked_at timestamptz;
