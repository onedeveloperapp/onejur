-- 0051 · o link do cliente · onejur · 2026-12-11
-- Tabelas, colunas, índices e dados. Função, procedimento, gatilho e política vão nos arquivos que se reaplicam
-- (packages/db/README.md).


-- The client's link (docs/PLANO.md F3; parity CA-063, CA-064): the client, who never has an account, reaches their
-- case by a link. A person of the firm makes it for a claimant of the case and sends it from the firm's own phone
-- (copied, or opened on WhatsApp) until OneJur writes on the firm's WhatsApp (F4). Each link is a row here, the token
-- is a core.access_links row of purpose `client` (only its SHA-256 kept), and a claimant has one live link at a time:
-- making a new one ends the old. How many times the client opened it is kept apart, out of the marks, so a visit never
-- moves a screen; the first opening moves the case (the client has it now).
create table cases.client_link_state (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references core.firms (id) on delete cascade,
  case_id uuid not null,
  party_id uuid not null references cases.parties (id) on delete cascade,
  access_link_id uuid not null unique references core.access_links (id) on delete cascade,
  made_by uuid references core.profiles (id) on delete set null,
  made_at timestamptz not null default now(),
  expires_at timestamptz not null,
  sent_at timestamptz,
  sent_by uuid references core.profiles (id) on delete set null,
  sent_how text,
  opened_at timestamptz,
  ended_at timestamptz,
  ended_by uuid references core.profiles (id) on delete set null,
  end_reason text,
  foreign key (case_id, org_id) references cases.cases (id, org_id) on delete cascade,
  constraint client_link_sent check ((sent_at is null) = (sent_how is null)),
  constraint client_link_sent_how check (sent_how is null or sent_how in ('copied', 'whatsapp')),
  constraint client_link_ended check ((ended_at is null) = (end_reason is null)),
  constraint client_link_end_reason check (end_reason is null or end_reason in ('renewed', 'by_firm', 'case_ended', 'party_left'))
);
create unique index client_link_state_live on cases.client_link_state (party_id) where ended_at is null;
create index client_link_state_case on cases.client_link_state (case_id, org_id);
create index client_link_state_org on cases.client_link_state (org_id);
create index client_link_state_made_by on cases.client_link_state (made_by);
create index client_link_state_sent_by on cases.client_link_state (sent_by);
create index client_link_state_ended_by on cases.client_link_state (ended_by);

create table cases.link_visits (
  link_id uuid primary key references cases.client_link_state (id) on delete cascade,
  opens integer not null default 0,
  last_at timestamptz,
  constraint link_visits_opens check (opens >= 0)
);

insert into ops.mark_sources (table_name, state, topic, firm_column, case_column, case_topic, reason, test_data) values
  ('cases.client_link_state', 'marks', 'casos', 'org_id', 'case_id', 'cliente', null, false),
  ('cases.link_visits', 'exempt', null, null, null, null, 'How many times a client opened a link: read with the link, never a screen''s mark.', false);
