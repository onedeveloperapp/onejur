-- 0066 · as horas de reuniao · onejur · 2026-12-12
-- Tabelas, colunas, índices e dados. Função, procedimento, gatilho e política vão nos arquivos que se reaplicam
-- (packages/db/README.md).

-- The work of the firm's people (docs/PLANO.md 4.2): the meetings with clients first (parity AT-032, AT-057); the
-- tasks and the Agenda join it in F7.
create schema if not exists work;

-- How each lawyer meets clients (parity AT-032, AT-057): how long a meeting takes, the gap after it, and the way (a call
-- on WhatsApp, a video room by its link, or at the office); a sócio's or an advogado's, set by themself or by who manages
-- the firm.
create table work.meeting_settings (
  org_id uuid not null references core.firms (id) on delete cascade,
  user_id uuid not null references core.profiles (id) on delete cascade,
  minutes int not null default 30,
  gap int not null default 0,
  mode text not null default 'call',
  video_link text,
  updated_by uuid references core.profiles (id) on delete set null,
  updated_at timestamptz not null default now(),
  primary key (org_id, user_id),
  constraint meeting_settings_minutes check (minutes in (15, 20, 30, 45, 60, 90)),
  constraint meeting_settings_gap check (gap in (0, 5, 10, 15, 20, 30, 45, 60)),
  constraint meeting_settings_mode check (mode in ('call', 'video', 'office')),
  constraint meeting_settings_video check ((mode = 'video') = (video_link is not null)
    and (video_link is null or (char_length(video_link) <= 300 and video_link ~ '^https://[^\s]+$')))
);
create index meeting_settings_user on work.meeting_settings (user_id);
create index meeting_settings_updated_by on work.meeting_settings (updated_by);

-- A lawyer's hours for meetings in a week, in Brasília's time: a weekday (0 Sunday) from one time to another.
create table work.meeting_hours (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null,
  user_id uuid not null,
  weekday smallint not null,
  starts time not null,
  ends time not null,
  foreign key (org_id, user_id) references work.meeting_settings (org_id, user_id) on delete cascade,
  constraint meeting_hours_weekday check (weekday between 0 and 6),
  constraint meeting_hours_order check (starts < ends)
);
create index meeting_hours_person on work.meeting_hours (org_id, user_id, weekday, starts);

insert into ops.mark_sources (table_name, state, topic, firm_column, reason, test_data) values
  ('work.meeting_settings', 'marks', 'reunioes', 'org_id', null, false),
  ('work.meeting_hours', 'marks', 'reunioes', 'org_id', null, false);
