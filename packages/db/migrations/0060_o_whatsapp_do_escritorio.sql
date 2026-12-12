-- 0060 · o whatsapp do escritorio · onejur · 2026-12-11
-- Tabelas, colunas, índices e dados. Função, procedimento, gatilho e política vão nos arquivos que se reaplicam
-- (packages/db/README.md).


-- The firm's WhatsApp (docs/PLANO.md F4; parity AT-001, AT-005, AT-006, AT-007, AT-013, AT-015): one number per firm,
-- the firm's contact, connected through the official Cloud API, through OpenWA as the firm's choice with the risk
-- accepted, or the simulator that stands where the vendor stands (development and the test firm only); its contacts,
-- one conversation per person who writes, with OneJur, a person of the firm, or the firm's phone (a person writing
-- on the phone app of a number in coexistence takes it), every message in and out (an outgoing one reserved and then sent, never
-- twice), and the people who asked it to stop.
create table msg.numbers (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references core.firms (id) on delete cascade,
  connection_id uuid,
  provider text not null,
  phone_number_id text not null,
  waba_id text,
  display_phone text not null,
  verified_name text,
  mode text not null default 'cloud',
  state text not null default 'active',
  disconnect_reason text,
  connected_by uuid references core.profiles (id) on delete set null,
  connected_at timestamptz not null default now(),
  disconnected_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, org_id),
  unique (provider, phone_number_id),
  foreign key (connection_id, org_id) references core.connections (id, org_id) on delete set null (connection_id),
  constraint numbers_provider check (provider in ('meta', 'openwa', 'simulator')),
  constraint numbers_ids check (phone_number_id ~ '^[A-Za-z0-9_.@:-]{3,80}$'
    and (waba_id is null or waba_id ~ '^[A-Za-z0-9_.-]{3,64}$')),
  constraint numbers_phone check (display_phone ~ '^[0-9]{8,15}$'),
  constraint numbers_mode check (mode in ('cloud', 'coexistence')),
  constraint numbers_state check (state in ('active', 'disconnected')),
  constraint numbers_ended check ((state = 'disconnected') = (disconnected_at is not null)),
  constraint numbers_reason check (disconnect_reason is null or disconnect_reason ~ '^[a-z_]{2,40}$')
);
-- One number in use per firm (AT-007): a second is refused while one is active.
create unique index numbers_one_active on msg.numbers (org_id) where state = 'active';
create index numbers_connection on msg.numbers (connection_id);
create index numbers_connected_by on msg.numbers (connected_by);

create table msg.contacts (
  number_id uuid not null,
  org_id uuid not null references core.firms (id) on delete cascade,
  wa_id text not null,
  saved_name text not null,
  updated_at timestamptz not null default now(),
  primary key (number_id, wa_id),
  foreign key (number_id, org_id) references msg.numbers (id, org_id) on delete cascade,
  constraint contacts_wa_id check (wa_id ~ '^[0-9]{8,15}$'),
  constraint contacts_name check (char_length(btrim(saved_name)) between 1 and 200)
);
create index contacts_org on msg.contacts (org_id);

create table msg.conversations (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references core.firms (id) on delete cascade,
  number_id uuid not null,
  wa_id text not null,
  profile_name text,
  person_id uuid,
  last_inbound_at timestamptz,
  last_message_at timestamptz,
  last_preview text,
  last_direction text,
  unread int not null default 0,
  state text not null default 'open',
  holder text not null default 'onejur',
  held_by uuid references core.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, org_id),
  unique (number_id, wa_id),
  foreign key (number_id, org_id) references msg.numbers (id, org_id) on delete cascade,
  foreign key (person_id, org_id) references core.people (id, org_id) on delete set null (person_id),
  constraint conversations_wa_id check (wa_id ~ '^[0-9]{8,15}$'),
  constraint conversations_texts check (coalesce(char_length(profile_name), 0) <= 200
    and coalesce(char_length(last_preview), 0) <= 200),
  constraint conversations_direction check (last_direction is null or last_direction in ('in', 'out')),
  constraint conversations_unread check (unread >= 0),
  constraint conversations_state check (state in ('open', 'closed')),
  constraint conversations_holder check (holder in ('onejur', 'person', 'phone') and (holder = 'person') = (held_by is not null))
);
create index conversations_org on msg.conversations (org_id, last_message_at desc nulls last);
create index conversations_person on msg.conversations (person_id);
create index conversations_held_by on msg.conversations (held_by);

create table msg.messages (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references core.firms (id) on delete cascade,
  conversation_id uuid not null,
  number_id uuid not null,
  direction text not null,
  origin text not null default 'cloud',
  wa_message_id text,
  kind text not null,
  body text,
  media jsonb,
  media_file_id uuid,
  reply_to text,
  state text not null,
  error_code text,
  sent_by uuid references core.profiles (id) on delete set null,
  author text not null,
  wa_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (number_id, wa_message_id),
  foreign key (conversation_id, org_id) references msg.conversations (id, org_id) on delete cascade,
  foreign key (number_id, org_id) references msg.numbers (id, org_id) on delete cascade,
  foreign key (media_file_id, org_id) references docs.files (id, org_id) on delete set null (media_file_id),
  constraint messages_direction check (direction in ('in', 'out')),
  constraint messages_origin check (origin in ('cloud', 'app', 'history')),
  constraint messages_kind check (kind in ('text', 'template', 'image', 'document', 'audio', 'video', 'sticker',
    'location', 'contacts', 'reaction', 'interactive', 'button', 'system', 'unsupported')),
  constraint messages_state check (
    (direction = 'in' and state = 'received')
    or (direction = 'out' and state in ('queued', 'sending', 'sent', 'delivered', 'read', 'failed', 'unconfirmed'))),
  constraint messages_author check (author in ('client', 'person', 'onejur', 'phone')
    and (direction = 'in') = (author = 'client') and (author = 'person') = (sent_by is not null)),
  constraint messages_body check (body is null or char_length(body) <= 4096),
  constraint messages_media check (media is null or jsonb_typeof(media) = 'object'),
  constraint messages_error check (error_code is null or error_code ~ '^[a-z0-9_]{1,63}$')
);
create index messages_conversation on msg.messages (conversation_id, created_at);
create index messages_org on msg.messages (org_id, created_at desc);
create index messages_outbox on msg.messages (created_at) where state = 'queued';
create index messages_sent_by on msg.messages (sent_by);
create index messages_media_file on msg.messages (media_file_id);

-- Who asked the firm's number to stop (AT-015): SAIR and its sisters stop what OneJur writes to that person on its own
-- (the notices); VOLTAR takes it back. A person of the firm may record it too.
create table msg.stops (
  org_id uuid not null references core.firms (id) on delete cascade,
  wa_id text not null,
  source text not null,
  recorded_by uuid references core.profiles (id) on delete set null,
  stopped_at timestamptz not null default now(),
  primary key (org_id, wa_id),
  constraint stops_wa_id check (wa_id ~ '^[0-9]{8,15}$'),
  constraint stops_source check (source in ('keyword', 'firm', 'link'))
);
create index stops_recorded_by on msg.stops (recorded_by);

insert into ops.mark_sources (table_name, state, topic, firm_column, reason, test_data) values
  ('msg.numbers', 'marks', 'conversas', 'org_id', null, false),
  ('msg.contacts', 'exempt', null, null, 'Read with its conversation, on demand.', false),
  ('msg.conversations', 'marks', 'conversas', 'org_id', null, true),
  ('msg.messages', 'marks', 'conversas', 'org_id', null, true),
  ('msg.stops', 'marks', 'conversas', 'org_id', null, false);
