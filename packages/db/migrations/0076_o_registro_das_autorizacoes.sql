-- 0076 · o registro das autorizacoes · onejur · 2026-12-12
-- Tabelas, colunas, índices e dados. Função, procedimento, gatilho e política vão nos arquivos que se reaplicam
-- (packages/db/README.md).


-- F4, the register of authorizations (docs/PLANO.md D35; parity AT-067; the owner, 2026-12-03; Provimento 205/2021):
-- the firm's broadcasts go only to its clients, to people it relates to, and to who asked or authorized before. The
-- register is built now; the broadcast itself stays off until the opinion on soliciting clients and the Meta app.
--
--   msg.authorizations   one answer of a person to whether they want the firm's news and content on the WhatsApp:
--                        the question exactly as it was asked (frozen in the row), the answer, the message that
--                        answered, and the revocation (SAIR, or asked of the firm). One current answer per person's
--                        WhatsApp in a firm; a new answer revokes the one before. Never deleted but with the firm.
--   broadcasts           a platform setting: ask, whether the attendant asks the question (at the end of the check of a
--                        client's data); send, whether broadcasts may go out (no code sends one yet). Both off.
create table msg.authorizations (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references core.firms (id) on delete cascade,
  person_id uuid,
  wa_id text not null,
  channel text not null,
  question text not null,
  answer text not null,
  message_id uuid,
  answered_at timestamptz not null default now(),
  revoked_at timestamptz,
  revoked_how text,
  constraint authorizations_person foreign key (person_id, org_id) references core.people (id, org_id) on delete set null (person_id),
  constraint authorizations_wa check (wa_id ~ '^[0-9]{8,15}$'),
  constraint authorizations_channel check (channel in ('whatsapp', 'form')),
  constraint authorizations_question check (char_length(btrim(question)) between 10 and 1000),
  constraint authorizations_answer check (answer in ('yes', 'no')),
  constraint authorizations_revoked check ((revoked_at is null) = (revoked_how is null)
                                           and (revoked_how is null or revoked_how in ('sair', 'new_answer', 'firm')))
);
create unique index authorizations_current on msg.authorizations (org_id, wa_id) where revoked_at is null;
create index authorizations_person on msg.authorizations (person_id, org_id);
create index authorizations_message on msg.authorizations (message_id);

insert into ops.mark_sources (table_name, state, topic, firm_column, reason, test_data) values
  ('msg.authorizations', 'exempt', null, null,
   'A register read on the person''s page when it loads; no card follows it.', false);
