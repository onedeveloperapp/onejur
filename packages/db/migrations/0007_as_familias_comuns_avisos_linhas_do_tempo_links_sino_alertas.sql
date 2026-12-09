-- 0007 · as famílias comuns: avisos, linhas do tempo, links, sino, alertas, importações e arquivos · principal · 2026-12-09
-- Tabelas, colunas, índices e dados. Função, procedimento, gatilho e política vão nos arquivos que se reaplicam
-- (packages/db/README.md).

-- The families every domain shares (docs/PLANO.md 4.2 and F0): written by the domains' commands and the worker through
-- the private functions of each family; ids and numbers in their details, never a person's data a reference would do.

-- "Onejuri wrote to someone": reserved before it is sent, once per kind, subject, recipient and occurrence. A message
-- may fail to go, never go twice: a send forgotten in 'sending' becomes 'unconfirmed', never a second send.
create table ops.outbound_notices (
  id bigint generated always as identity primary key,
  org_id uuid references core.firms (id) on delete cascade,
  kind text not null,
  channel text not null,
  subject_type text not null,
  subject_id text not null,
  recipient text not null,
  occurrence text not null default '',
  state text not null default 'reserved',
  reason text,
  reserved_at timestamptz not null default now(),
  sending_at timestamptz,
  sent_at timestamptz,
  constraint outbound_notices_once unique (kind, subject_type, subject_id, recipient, occurrence),
  constraint outbound_notices_kind check (kind ~ '^[a-z]+[.][a-z_]+$'),
  constraint outbound_notices_channel check (channel in ('whatsapp', 'email', 'push', 'bell')),
  constraint outbound_notices_state check (state in ('reserved', 'sending', 'sent', 'skipped', 'failed', 'unconfirmed'))
);
create index outbound_notices_org on ops.outbound_notices (org_id, reserved_at desc);
create index outbound_notices_sending on ops.outbound_notices (sending_at) where state = 'sending';

-- The timelines: of a case, a task, a candidate, a conversation, a card of the funnel.
create table ops.entity_events (
  id bigint generated always as identity primary key,
  org_id uuid not null references core.firms (id) on delete cascade,
  entity_type text not null,
  entity_id text not null,
  kind text not null,
  actor_type text not null,
  actor_id uuid,
  detail jsonb not null default '{}'::jsonb,
  at timestamptz not null default now(),
  constraint entity_events_kind check (kind ~ '^[a-z]+[.][a-z_]+$'),
  constraint entity_events_actor check (actor_type in ('person', 'support', 'system', 'ai', 'client'))
);
create index entity_events_entity on ops.entity_events (entity_type, entity_id, at desc);
create index entity_events_org on ops.entity_events (org_id, at desc);

-- The links by token, kept only as the token's hash (the token is shown once, to whoever made it).
create table core.access_links (
  id uuid primary key default gen_random_uuid(),
  org_id uuid references core.firms (id) on delete cascade,
  purpose text not null,
  token_hash bytea not null unique,
  subject_type text not null,
  subject_id text not null,
  expires_at timestamptz,
  revoked_at timestamptz,
  created_by uuid references core.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  constraint access_links_purpose check (purpose ~ '^[a-z_]+$')
);
create index access_links_subject on core.access_links (subject_type, subject_id);

-- The bell: a person's notices, idempotent by their source, and how far the person has seen.
create table msg.notifications (
  id bigint generated always as identity primary key,
  org_id uuid references core.firms (id) on delete cascade,
  user_id uuid not null references core.profiles (id) on delete cascade,
  kind text not null,
  message_key text not null,
  params jsonb not null default '{}'::jsonb,
  link text,
  source_key text not null,
  created_at timestamptz not null default now(),
  read_at timestamptz,
  constraint notifications_once unique (user_id, source_key)
);
create index notifications_user on msg.notifications (user_id, created_at desc);

create table msg.bell_state (
  user_id uuid primary key references core.profiles (id) on delete cascade,
  seen_until timestamptz not null default '-infinity'
);

-- The app's failures per route or action and window of 15 minutes (C21), written by the server's own role; the
-- worker looks at the rate on its tick.
create table ops.alerts (
  id bigint generated always as identity primary key,
  kind text not null,
  key text not null,
  window_start timestamptz not null,
  code text,
  count int not null default 0,
  first_at timestamptz not null default now(),
  last_at timestamptz not null default now(),
  sent_at timestamptz,
  constraint alerts_once unique (kind, key, window_start),
  constraint alerts_kind check (kind ~ '^[a-z_]+$')
);

-- A heavy card's numbers that depend on no viewer, keyed by firm, card, revision and class (docs/PLANO.md 4.3).
create table ops.read_cache (
  key text primary key,
  org_id uuid references core.firms (id) on delete cascade,
  value jsonb not null,
  created_at timestamptz not null default now()
);

-- Imports: a portfolio, the DJEN's history, deadlines, old accounts.
create table ops.import_batches (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references core.firms (id) on delete cascade,
  kind text not null,
  state text not null default 'received',
  rows_total int not null default 0,
  rows_ok int not null default 0,
  rows_failed int not null default 0,
  created_by uuid references core.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint import_batches_id_org unique (id, org_id),
  constraint import_batches_state check (state in ('received', 'checking', 'ready', 'applying', 'done', 'failed'))
);

create table ops.import_rows (
  batch_id uuid not null,
  org_id uuid not null,
  line int not null,
  data jsonb not null,
  outcome text not null default 'pending',
  code text,
  primary key (batch_id, line),
  foreign key (batch_id, org_id) references ops.import_batches (id, org_id) on delete cascade,
  constraint import_rows_outcome check (outcome in ('pending', 'ok', 'skipped', 'error'))
);

-- The firm's files: what Storage keeps, described here (the bytes stay in Storage).
create table docs.files (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references core.firms (id) on delete cascade,
  bucket text not null,
  path text not null,
  kind text,
  mime text not null,
  bytes bigint not null,
  sha256 text,
  uploaded_by uuid references core.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  deleted_at timestamptz,
  constraint files_id_org unique (id, org_id),
  constraint files_place unique (bucket, path),
  constraint files_bytes check (bytes >= 0)
);

insert into ops.mark_sources (table_name, state, topic, firm_column, reason) values
  ('ops.outbound_notices', 'exempt', null, null, 'The domain''s own row says what was sent; read on demand.'),
  ('ops.entity_events', 'marks', 'historico', 'org_id', null),
  ('core.access_links', 'exempt', null, null, 'A link''s screen reads its own subject.'),
  ('msg.notifications', 'marks', 'sino', 'org_id', null),
  ('msg.bell_state', 'exempt', null, null, 'Each person''s own; the bell reads it with the list.'),
  ('ops.alerts', 'exempt', null, null, 'The operator''s, read on demand and by the worker.'),
  ('ops.read_cache', 'exempt', null, null, 'A cache; the marks it follows are the cards'' own.'),
  ('ops.import_batches', 'marks', 'casos', 'org_id', null),
  ('ops.import_rows', 'exempt', null, null, 'Read per batch, on demand.'),
  ('docs.files', 'marks', 'documentos', 'org_id', null);
