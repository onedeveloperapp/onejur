-- 0065 · o atendente e os colegas · onejur · 2026-12-12
-- Tabelas, colunas, índices e dados. Função, procedimento, gatilho e política vão nos arquivos que se reaplicam
-- (packages/db/README.md).

-- The firm's attendant (parity AT-025): the name the firm gives its virtual assistant, or none ("o assistente virtual
-- do escritório"); with a name or without, it always says it is the assistant. A typed setting of the attendance.
create table msg.settings (
  org_id uuid primary key references core.firms (id) on delete cascade,
  attendant_name text,
  updated_by uuid references core.profiles (id) on delete set null,
  updated_at timestamptz not null default now(),
  constraint settings_attendant check (attendant_name is null
    or (char_length(btrim(attendant_name)) between 2 and 40 and attendant_name ~ '^[[:alpha:] .''-]+$'))
);
create index settings_updated_by on msg.settings (updated_by);

-- Colleagues outside the firm (parity AT-028; the owner, 2026-12-03): lawyers the firm refers people to in an area it
-- does not serve, never called "Parceiro". The firm declares each one knows OneJur passes their contact. Removing one
-- keeps the referrals made to them.
create table msg.colleagues (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references core.firms (id) on delete cascade,
  name text not null,
  oab_uf text not null,
  oab_number text not null,
  city text not null,
  phone text,
  email text,
  position int not null default 0,
  aware_at timestamptz not null default now(),
  created_by uuid references core.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  removed_at timestamptz,
  removed_by uuid references core.profiles (id) on delete set null,
  unique (id, org_id),
  constraint colleagues_name check (char_length(btrim(name)) between 3 and 120 and name !~ '[[:cntrl:]]'),
  constraint colleagues_oab check (oab_uf ~ '^[A-Z]{2}$' and oab_number ~ '^[0-9]{1,7}[A-Z]?$'),
  constraint colleagues_city check (char_length(btrim(city)) between 2 and 80 and city !~ '[[:cntrl:]]'),
  constraint colleagues_phone check (phone is null or phone ~ '^[0-9]{10,11}$'),
  constraint colleagues_email check (email is null or (char_length(email) <= 254 and email ~ '^[^@\s]+@[^@\s]+\.[^@\s]+$')),
  constraint colleagues_contact check (phone is not null or email is not null)
);
create index colleagues_org on msg.colleagues (org_id, position, created_at) where removed_at is null;
create index colleagues_created_by on msg.colleagues (created_by);
create index colleagues_removed_by on msg.colleagues (removed_by);

create table msg.colleague_areas (
  colleague_id uuid not null,
  org_id uuid not null,
  law_area text not null references ref.law_areas (key) on delete restrict,
  primary key (colleague_id, law_area),
  foreign key (colleague_id, org_id) references msg.colleagues (id, org_id) on delete cascade
);
create index colleague_areas_org on msg.colleague_areas (org_id, law_area);
create index colleague_areas_law on msg.colleague_areas (law_area);

-- A referral OneJur made in a conversation: to whom, of which area, and why that colleague (the city the person said,
-- the state of their WhatsApp, or the first of the list; rule referral-v1).
create table msg.referrals (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references core.firms (id) on delete cascade,
  conversation_id uuid not null,
  colleague_id uuid not null,
  law_area text not null references ref.law_areas (key) on delete restrict,
  chosen_by text not null,
  rule text not null default 'referral-v1',
  created_at timestamptz not null default now(),
  foreign key (conversation_id, org_id) references msg.conversations (id, org_id) on delete cascade,
  foreign key (colleague_id, org_id) references msg.colleagues (id, org_id) on delete restrict,
  constraint referrals_chosen check (chosen_by in ('city', 'state', 'first'))
);
create index referrals_org on msg.referrals (org_id, created_at desc);
create index referrals_conversation on msg.referrals (conversation_id);
create index referrals_colleague on msg.referrals (colleague_id);
create index referrals_law on msg.referrals (law_area);

alter table msg.conversation_flow drop constraint flow_path;
alter table msg.conversation_flow add constraint flow_path check (path is null or path in ('new', 'case', 'team', 'referred'));

insert into ops.mark_sources (table_name, state, topic, firm_column, reason, test_data) values
  ('msg.settings', 'marks', 'conversas', 'org_id', null, false),
  ('msg.colleagues', 'marks', 'conversas', 'org_id', null, false),
  ('msg.colleague_areas', 'marks', 'conversas', 'org_id', null, false),
  ('msg.referrals', 'marks', 'conversas', 'org_id', null, true);
