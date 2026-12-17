-- 0148 · resposta-do-onejur-aprovada · onejur · 2026-12-17
-- Tabelas, colunas, índices e dados. Função, procedimento, gatilho e política vão nos arquivos que se reaplicam
-- (packages/db/README.md).

-- OneJur's answer a person approved (parity AT-020; the review of 2026-12-17, atendimento-12): sending OneJur's answer
-- that waited for "Enviar", as it was written, kept the message as the person's own, with their name and never OneJur's,
-- and a text the person wrote over it "approved" it too, the conversation staying with OneJur. Now the answer sent as
-- written stays OneJur's, with who approved it; any other text is the person's, and takes the conversation.
--   msg.messages  gains who approved OneJur's answer, only on a message of OneJur's.
alter table msg.messages
  add column approved_by uuid references core.profiles (id) on delete set null,
  add constraint messages_approved check (approved_by is null or author = 'onejur');
create index messages_approved_by on msg.messages (approved_by) where approved_by is not null;
