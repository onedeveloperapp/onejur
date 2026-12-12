-- 0064 · os avisos do processo ao cliente · onejur · 2026-12-12
-- Tabelas, colunas, índices e dados. Função, procedimento, gatilho e política vão nos arquivos que se reaplicam
-- (packages/db/README.md).

-- The firm's acceptance of the risk of WhatsApp Web (D34, D55, 2026-12-12): with it, the process notices (only the kinds
-- notice.*, parity AT-058) go out of the 24 hours a client's message opens, through a number of WhatsApp Web; without
-- it, only inside them. Who accepted and when stays; taking it back deletes the row and is recorded in the audit.
create table msg.web_risks (
  org_id uuid primary key references core.firms (id) on delete cascade,
  accepted_by uuid references core.profiles (id) on delete set null,
  accepted_at timestamptz not null default now(),
  version text not null,
  constraint web_risks_version check (version ~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$')
);
create index web_risks_accepted_by on msg.web_risks (accepted_by);

-- A notice to a client is a message of the conversation, written by OneJur, tied to its reservation.
alter table msg.messages add column notice_id bigint references ops.outbound_notices (id) on delete set null;
create index messages_notice on msg.messages (notice_id) where notice_id is not null;
create index outbound_notices_subject on ops.outbound_notices (subject_type, subject_id) where kind like 'notice.%';

insert into ops.mark_sources (table_name, state, topic, firm_column, reason, test_data) values
  ('msg.web_risks', 'marks', 'conversas', 'org_id', null, false);
