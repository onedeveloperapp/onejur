-- 0129 · o whatsapp web pelo openwa · onejur · 2026-12-15
-- Tabelas, colunas, índices e dados. Função, procedimento, gatilho e política vão nos arquivos que se reaplicam
-- (packages/db/README.md).

-- WhatsApp Web through the platform's OpenWA, the way of the pilot (the user, 2026-12-15: the unofficial API until the
-- pilot ends, the official one after; decisions of 2026-11-11 and D55). Only the worker speaks to OpenWA, on the VPS's
-- own network, both ways: it makes a session, reads its QR, sends, and takes what the session delivers. The app never
-- reaches OpenWA, so OpenWA has no public address.

-- A linking by QR: of the firm's number (org_id set, the risk of WhatsApp Web accepted by who asked, in the version of
-- the words they read) or of OneJur's own number, which tells the team (org_id null, asked by an operator). The worker
-- makes or starts the session, writes each QR as it comes, and ends the linking: linked (the number recorded), expired
-- (nobody read the QR in time), failed or cancelled. A linking of a number already in use reads the QR again for the
-- same session (number_id set), so the conversations stay with their number. One open linking per firm, and one for
-- OneJur. The QR is kept only while the linking is open.
create table msg.web_links (
  id uuid primary key default gen_random_uuid(),
  org_id uuid references core.firms (id) on delete cascade,
  asked_by uuid references core.profiles (id) on delete set null,
  risk_version text,
  number_id uuid,
  session_id text,
  state text not null default 'asked',
  qr text,
  qr_at timestamptz,
  phone text,
  failure text,
  session_ended_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  ended_at timestamptz,
  constraint web_links_state check (state in ('asked', 'starting', 'qr', 'linked', 'expired', 'failed', 'cancelled')),
  constraint web_links_ended check ((state in ('linked', 'expired', 'failed', 'cancelled')) = (ended_at is not null)),
  constraint web_links_qr check (qr is null or (state = 'qr' and qr like 'data:image/png;base64,%'
    and char_length(qr) <= 60000)),
  constraint web_links_session check (session_id is null or session_id ~ '^[A-Za-z0-9_.:-]{3,80}$'),
  constraint web_links_phone check (phone is null or phone ~ '^[0-9]{8,15}$'),
  constraint web_links_failure check (failure is null or failure ~ '^[a-z_]{2,40}$'),
  constraint web_links_risk check ((org_id is null) = (risk_version is null)),
  constraint web_links_risk_version check (risk_version is null or risk_version ~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$')
);
create unique index web_links_open on msg.web_links (coalesce(org_id, '00000000-0000-0000-0000-000000000000'::uuid))
  where ended_at is null;
create index web_links_org on msg.web_links (org_id, created_at desc);
create index web_links_asked_by on msg.web_links (asked_by);
create index web_links_session_due on msg.web_links (ended_at)
  where session_id is not null and number_id is null and state <> 'linked' and session_ended_at is null;

-- How a number of WhatsApp Web stands, read by the worker every few minutes: ready, or offline since a moment (the phone
-- off for long, WhatsApp asking the QR again); who manages the firm is told once it has been offline a while. A session
-- whose number was disconnected is ended at OpenWA, and the moment is kept so it is ended once.
alter table msg.numbers
  add column web_state text,
  add column web_offline_since timestamptz,
  add column web_checked_at timestamptz,
  add column web_told_at timestamptz,
  add column session_ended_at timestamptz,
  add constraint numbers_web check (web_state is null or (provider = 'openwa' and web_state in ('ready', 'offline'))),
  add constraint numbers_web_offline check ((web_state is not distinct from 'offline') = (web_offline_since is not null));
create index numbers_web on msg.numbers (provider) where provider = 'openwa' and state = 'active';
create index numbers_session_due on msg.numbers (disconnected_at)
  where provider = 'openwa' and state = 'disconnected' and session_ended_at is null;

-- OneJur's own WhatsApp (the user, 2026-12-15): the number that tells the people of the firms what cannot wait (a code
-- the court asked, a batch that stopped, a hearing's guide), never a client. One in use; linked and cut by an operator.
create table msg.platform_numbers (
  id uuid primary key default gen_random_uuid(),
  session_id text not null unique,
  display_phone text not null,
  state text not null default 'active',
  web_state text not null default 'ready',
  web_offline_since timestamptz,
  web_checked_at timestamptz,
  web_told_at timestamptz,
  connected_by uuid references core.profiles (id) on delete set null,
  connected_at timestamptz not null default now(),
  disconnected_at timestamptz,
  disconnect_reason text,
  session_ended_at timestamptz,
  constraint platform_numbers_session check (session_id ~ '^[A-Za-z0-9_.:-]{3,80}$'),
  constraint platform_numbers_phone check (display_phone ~ '^[0-9]{8,15}$'),
  constraint platform_numbers_state check (state in ('active', 'disconnected')),
  constraint platform_numbers_ended check ((state = 'disconnected') = (disconnected_at is not null)),
  constraint platform_numbers_web check (web_state in ('ready', 'offline')),
  constraint platform_numbers_web_offline check ((web_state = 'offline') = (web_offline_since is not null)),
  constraint platform_numbers_reason check (disconnect_reason is null or disconnect_reason ~ '^[a-z_]{2,40}$')
);
create unique index platform_numbers_one_active on msg.platform_numbers ((true)) where state = 'active';
create index platform_numbers_connected_by on msg.platform_numbers (connected_by);
create index platform_numbers_session_due on msg.platform_numbers (disconnected_at)
  where state = 'disconnected' and session_ended_at is null;

-- Whether a person takes the urgent lines of their bell on their own WhatsApp too, from OneJur's number; yes by default.
alter table core.person_settings add column team_whatsapp boolean not null default true;

insert into ops.mark_sources (table_name, state, topic, firm_column, reason, test_data) values
  ('msg.web_links', 'marks', 'conversas', 'org_id', null, false),
  ('msg.platform_numbers', 'exempt', null, null,
   'OneJur''s own number has no firm; the operator reads it on demand through a definer read.', false);
