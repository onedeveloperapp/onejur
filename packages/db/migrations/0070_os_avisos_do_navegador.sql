-- 0070 · os avisos do navegador · onejur · 2026-12-12
-- Tabelas, colunas, índices e dados. Função, procedimento, gatilho e política vão nos arquivos que se reaplicam
-- (packages/db/README.md).

-- The devices where a person allowed the browser's notices (parity AT-054): each browser's subscription (its push
-- service's address and the keys only that browser derives the message with), the person's own, kept until the person
-- turns it off there, the push service says it is gone, or it fails ten times in a row. A notice of the attendance (a
-- client writing in a conversation the person holds, a mention in a note or a room, a line of the bell) reaches it.
create table core.push_devices (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references core.profiles (id) on delete cascade,
  endpoint text not null unique,
  p256dh text not null,
  auth text not null,
  label text,
  failures int not null default 0,
  last_ok_at timestamptz,
  created_at timestamptz not null default now(),
  constraint push_devices_endpoint check (endpoint ~ '^https://' and char_length(endpoint) <= 1000),
  constraint push_devices_keys check (p256dh ~ '^[A-Za-z0-9_-]{80,100}$' and auth ~ '^[A-Za-z0-9_-]{16,32}$'),
  constraint push_devices_label check (label is null or char_length(label) <= 80),
  constraint push_devices_failures check (failures >= 0)
);
create index push_devices_user on core.push_devices (user_id);

insert into ops.mark_sources (table_name, state, topic, firm_column, reason, test_data) values
  ('core.push_devices', 'exempt', null, null, 'A person''s own devices, read by the person and the worker only.', false);
