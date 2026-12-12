-- 0072 · os links para assinar na conversa · onejur · 2026-12-12
-- Tabelas, colunas, índices e dados. Função, procedimento, gatilho e política vão nos arquivos que se reaplicam
-- (packages/db/README.md).

-- The signing links OneJur wrote in the conversation (parity AT-041): each envelope's link said once to each signer,
-- with the message that carried it.
create table msg.signature_tells (
  envelope_id uuid not null references docs.signature_envelopes (id) on delete cascade,
  party_id uuid not null references cases.parties (id) on delete cascade,
  org_id uuid not null references core.firms (id) on delete cascade,
  message_id uuid references msg.messages (id) on delete set null,
  told_at timestamptz not null default now(),
  primary key (envelope_id, party_id)
);
create index signature_tells_org on msg.signature_tells (org_id);
create index signature_tells_party on msg.signature_tells (party_id);
create index signature_tells_message on msg.signature_tells (message_id);

insert into ops.mark_sources (table_name, state, topic, firm_column, reason, test_data) values
  ('msg.signature_tells', 'exempt', null, null, 'Read with the conversation''s messages, never on a live screen.', false);
