-- 0073 · os documentos pela conversa · onejur · 2026-12-12
-- Tabelas, colunas, índices e dados. Função, procedimento, gatilho e política vão nos arquivos que se reaplicam
-- (packages/db/README.md).

-- The documents a client sends on the WhatsApp (parity AT-012, AT-034, AT-040): what became of a media received
-- (fetched from the vendor and kept among the firm's files, gone, or refused for its kind or size), and the document
-- OneJur asked last in the conversation, one at a time, which the next file the client sends answers.
alter table msg.messages add column media_state text;
alter table msg.messages add constraint messages_media_state check (media_state is null
  or media_state in ('fetching', 'stored', 'gone', 'refused'));
alter table msg.conversation_flow add column paper_asked uuid references cases.needs (id) on delete set null;
alter table msg.conversation_flow add column paper_asked_at timestamptz;
create index flow_paper_asked on msg.conversation_flow (paper_asked);
