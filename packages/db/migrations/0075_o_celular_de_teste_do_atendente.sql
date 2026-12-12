-- 0075 · o celular de teste do atendente · onejur · 2026-12-12
-- Tabelas, colunas, índices e dados. Função, procedimento, gatilho e política vão nos arquivos que se reaplicam
-- (packages/db/README.md).


-- F4, the attendant's test phone (docs/PLANO.md 4.5; parity AT-038; the owner, 2026-12-03: it comes back simulating the
-- conversation alone): who manages the firm or a sócio writes as somebody would write and reads what the attendant
-- would answer, by the firm's AI, recorded and billed, as a new contact or as the client of an open case they choose.
--
--   msg.attendant_tests   one test conversation of a person: what they wrote and what the attendant answered, the
--                         triage by an area's script under way, and what the attendant would do (open a case, refer
--                         to a colleague, call a person). Read by that person alone; run by the job msg.attendant_test
--                         on the interactive lane. Nothing else is written: no case, no message, no approval.
--   attendant_tests_per_hour   the most answers a firm asks of the test phone in an hour (the old platform's 120).
create table msg.attendant_tests (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references core.firms (id) on delete cascade,
  user_id uuid not null references core.profiles (id) on delete cascade,
  case_id uuid,
  messages jsonb not null default '[]'::jsonb,
  intake jsonb,
  status text not null default 'waiting',
  outcome jsonb,
  code text,
  asked_at timestamptz not null default now(),
  finished_at timestamptz,
  created_at timestamptz not null default now(),
  constraint attendant_tests_case foreign key (case_id, org_id) references cases.cases (id, org_id) on delete cascade,
  constraint attendant_tests_messages check (jsonb_typeof(messages) = 'array' and jsonb_array_length(messages) <= 60),
  constraint attendant_tests_intake check (intake is null or jsonb_typeof(intake) = 'object'),
  constraint attendant_tests_status check (status in ('waiting', 'done', 'failed')),
  constraint attendant_tests_outcome check (outcome is null or jsonb_typeof(outcome) = 'object'),
  constraint attendant_tests_code check (code is null or code ~ '^[a-z0-9_.-]{1,64}$'),
  constraint attendant_tests_finished check ((status = 'waiting') = (finished_at is null))
);
create index attendant_tests_user on msg.attendant_tests (user_id, created_at desc);
create index attendant_tests_org on msg.attendant_tests (org_id, asked_at desc);
create index attendant_tests_case on msg.attendant_tests (case_id, org_id);

insert into ops.mark_sources (table_name, state, topic, firm_column, reason, test_data) values
  ('msg.attendant_tests', 'exempt', null, null,
   'The test phone reads its own row until the answer comes; no card follows it.', false);
