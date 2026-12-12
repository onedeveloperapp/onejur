-- 0067 · as reunioes com o cliente · onejur · 2026-12-12
-- Tabelas, colunas, índices e dados. Função, procedimento, gatilho e política vão nos arquivos que se reaplicam
-- (packages/db/README.md).

-- A meeting with a lawyer, asked in the conversation (parity AT-032; the canvas accepted on 2026-12-04): OneJur offers
-- the free times of a lawyer (offered), or passes the choice to a person (to_person); the client chooses one (scheduled);
-- after it, a lawyer says how the case goes on (done, with its outcome); or it is called off (cancelled). Each meeting
-- of a conversation, of the client's case when there is one.
create table work.client_meetings (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references core.firms (id) on delete cascade,
  conversation_id uuid not null,
  case_id uuid,
  lawyer_id uuid references core.profiles (id) on delete set null,
  status text not null,
  blocks boolean not null default false,
  subject text,
  offered jsonb not null default '[]'::jsonb,
  offered_at timestamptz,
  starts_at timestamptz,
  ends_at timestamptz,
  mode text,
  video_link text,
  booked_at timestamptz,
  replaces_id uuid,
  reminded_at timestamptz,
  reminder text,
  outcome text,
  decided_by uuid references core.profiles (id) on delete set null,
  decided_at timestamptz,
  cancelled_at timestamptz,
  cancel_reason text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, org_id),
  foreign key (conversation_id, org_id) references msg.conversations (id, org_id) on delete cascade,
  foreign key (case_id, org_id) references cases.cases (id, org_id) on delete set null (case_id),
  foreign key (replaces_id, org_id) references work.client_meetings (id, org_id) on delete set null (replaces_id),
  constraint client_meetings_status check (status in ('offered', 'to_person', 'scheduled', 'done', 'cancelled')),
  constraint client_meetings_mode check (mode is null or mode in ('call', 'video', 'office')),
  constraint client_meetings_offered check (jsonb_typeof(offered) = 'array' and jsonb_array_length(offered) <= 6),
  constraint client_meetings_time check (
    (status not in ('scheduled', 'done') or (starts_at is not null and ends_at is not null and mode is not null))
    and (starts_at is null or ends_at > starts_at)),
  constraint client_meetings_subject check (subject is null or char_length(subject) between 1 and 200),
  constraint client_meetings_reminder check (reminder is null or reminder in ('sent', 'not_sent')),
  constraint client_meetings_outcome check ((outcome is null or outcome in ('seguir', 'remarcar', 'faltou'))
    and ((status = 'done') = (outcome is not null))),
  constraint client_meetings_cancel check ((status = 'cancelled') = (cancelled_at is not null)
    and (cancel_reason is null or cancel_reason in ('client', 'rescheduled', 'firm')))
);
create index client_meetings_org on work.client_meetings (org_id, starts_at);
create index client_meetings_conversation on work.client_meetings (conversation_id, created_at desc);
create index client_meetings_case on work.client_meetings (case_id);
create index client_meetings_lawyer on work.client_meetings (lawyer_id, starts_at) where status = 'scheduled';
create index client_meetings_replaces on work.client_meetings (replaces_id);
create index client_meetings_decided_by on work.client_meetings (decided_by);

-- A case stopped until a meeting (parity AT-032): while it lasts, OneJur asks the client nothing of the case (no
-- document, no answer), and the process notices go on; a lawyer ends it after the meeting.
create table cases.case_pauses (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references core.firms (id) on delete cascade,
  case_id uuid not null,
  meeting_id uuid,
  started_at timestamptz not null default now(),
  ended_at timestamptz,
  ended_by uuid references core.profiles (id) on delete set null,
  end_kind text,
  foreign key (case_id, org_id) references cases.cases (id, org_id) on delete cascade,
  foreign key (meeting_id, org_id) references work.client_meetings (id, org_id) on delete set null (meeting_id),
  constraint case_pauses_end check ((ended_at is null) = (end_kind is null)
    and (end_kind is null or end_kind in ('seguir', 'desfeita')))
);
create unique index case_pauses_open on cases.case_pauses (case_id) where ended_at is null;
create index case_pauses_org on cases.case_pauses (org_id);
create index case_pauses_meeting on cases.case_pauses (meeting_id);
create index case_pauses_ended_by on cases.case_pauses (ended_by);

insert into ops.mark_sources (table_name, state, topic, firm_column, reason, test_data) values
  ('work.client_meetings', 'marks', 'reunioes', 'org_id', null, true),
  ('cases.case_pauses', 'marks', 'casos', 'org_id', null, true);
