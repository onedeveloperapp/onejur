-- 0079 · as perguntas do relato pela conversa · onejur · 2026-12-13
-- Tabelas, colunas, índices e dados. Função, procedimento, gatilho e política vão nos arquivos que se reaplicam
-- (packages/db/README.md).

-- The questions about what the client's account lacks, asked in the conversation one at a time (parity AT-043, AT-045,
-- CA-032; docs/PLANO.md 4.5, line 18): each answer keeps the channel it came by (the link, the WhatsApp with the
-- message that answered, or a person of the firm for the client), and the conversation keeps the question OneJur asked
-- last, which the client's next text answers.
alter table cases.answers add column channel text;
alter table cases.answers add column message_id uuid references msg.messages (id) on delete set null;
update cases.answers set channel = case when answered_by = 'firm' then 'firm' else 'link' end where answer is not null;
alter table cases.answers add constraint answers_channel check (
  (answer is null) = (channel is null)
  and (channel is null or channel in ('link', 'whatsapp', 'firm'))
  and ((channel = 'firm') = (answered_by = 'firm'))
  and (message_id is null or channel = 'whatsapp'));
create index answers_message on cases.answers (message_id);

alter table msg.conversation_flow add column question_asked uuid references cases.answers (id) on delete set null;
alter table msg.conversation_flow add column question_asked_at timestamptz;
create index flow_question_asked on msg.conversation_flow (question_asked);
