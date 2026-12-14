-- 0099 · a agenda google do escritorio · onejur · 2026-12-14
-- Tabelas, colunas, índices e dados. Função, procedimento, gatilho e política vão nos arquivos que se reaplicam
-- (packages/db/README.md).


-- The firm's Google calendar of hearings (docs/PLANO.md F6, pronto 6; parity TB-055): a person who manages the firm
-- account connects a Google account; OneJur makes a secondary calendar of the firm's hearings there and writes each one
-- as an event of its own id, taking out the cancelled ones. The event names nobody of the case, sends no e-mail and
-- invites nobody; the only scope is calendar.app.created; a calendar that stopped is said and not tried again until
-- someone brings it back. The grant is a vendor's token, sealed in the vault as the firm's connection.
--
--   core.firm_calendars    the firm's calendar: the connection whose grant writes it, its id at Google, its state.
--   core.calendar_pending  a connection in course, for ten minutes: the state's hash and who started it.
--   lawsuits.hearings      gains when its event was last written, and why it could not be.
create table core.firm_calendars (
  org_id uuid primary key references core.firms (id) on delete cascade,
  connection_id uuid not null,
  calendar_id text,
  time_zone text not null default 'America/Sao_Paulo',
  state text not null default 'ok',
  lost_at timestamptz,
  lost_reason text,
  connected_by uuid references core.profiles (id) on delete set null,
  connected_at timestamptz not null default now(),
  foreign key (connection_id, org_id) references core.connections (id, org_id) on delete cascade,
  constraint firm_calendars_state check (state in ('ok', 'lost')),
  constraint firm_calendars_lost check ((state = 'lost') = (lost_at is not null)),
  constraint firm_calendars_reason check (lost_reason is null or lost_reason ~ '^[a-z_]{2,40}$'),
  constraint firm_calendars_calendar check (calendar_id is null or char_length(calendar_id) between 3 and 300)
);
create index firm_calendars_connection on core.firm_calendars (connection_id, org_id);
create index firm_calendars_connected_by on core.firm_calendars (connected_by);

create table core.calendar_pending (
  state_hash bytea primary key,
  org_id uuid not null references core.firms (id) on delete cascade,
  user_id uuid not null references core.profiles (id) on delete cascade,
  expires_at timestamptz not null default now() + interval '10 minutes'
);
create index calendar_pending_user on core.calendar_pending (user_id);
create index calendar_pending_org on core.calendar_pending (org_id);

alter table lawsuits.hearings add column calendar_synced_at timestamptz,
  add column calendar_failure text,
  add constraint hearings_calendar_failure check (calendar_failure is null or calendar_failure ~ '^[a-z_]{2,40}$');

insert into ref.work_kinds (kind, minutes, description) values
  ('lawsuits.hearing_on_calendar', 1, 'Escreveu uma audiência na agenda Google do escritório.');

insert into ops.sources (source, concurrency) values ('google-calendar', 2) on conflict (source) do nothing;

insert into ops.mark_sources (table_name, state, topic, firm_column, case_column, case_topic, reason, test_data) values
  ('core.firm_calendars', 'marks', 'conexoes', 'org_id', null, null, null, false),
  ('core.calendar_pending', 'exempt', null, 'org_id', null, null, 'A connection in course for ten minutes, read only by the return from Google.', false);
