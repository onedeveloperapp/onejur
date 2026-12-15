-- 0130 · as tarefas e os pops · onejur · 2026-12-15
-- Tabelas, colunas, índices e dados. Função, procedimento, gatilho e política vão nos arquivos que se reaplicam
-- (packages/db/README.md).

-- The firm's tasks and its procedures (docs/PLANO.md F11; parity TR-027 to TR-039, TR-A03, TR-A04, TR-A08; ONE's 0320,
-- rewritten as commands): the board's columns, the tasks with their checklist and comments, the POPs and each time one
-- was put in motion, and the task OneJur proposes from a conversation. The history of a task is ops.entity_events
-- (entity task), never a table of its own; what waits for a person is ops.attention; the day of a POP's task is counted
-- by the rule tarefa-v1 in TypeScript and kept here with the rule's version.
--
--   work.task_columns      the firm's board: A fazer, Fazendo, Revisão and Feito by default, each of a stage (todo,
--                          doing, review, done), so OneJur knows where its own work goes and a done column closes a
--                          task. Seeded by the command that founds a firm (and here for the firms that exist); who
--                          decides for the firm names and orders them, and a column with tasks never leaves (TR-028).
--   work.pops              the firm's procedures: what pulls one (a confirmed deadline of the acts it names, a case
--                          opened, an admission, an exit, a person) and up to 30 steps, each with when it falls (D+N,
--                          D-N, "u" for working days), who does it and its checklist. A POP used leaves by archiving
--                          with its reason, never by deleting (TR-032).
--   work.pop_runs          each time a POP was put in motion or a deadline was told no POP: once per deadline, once per
--                          case opened, once per POP and person admitted or leaving; pending while the worker counts
--                          its days (work.pop_apply), applied with the rule's version and how many tasks it made.
--   work.tasks             a task: its title and notes (the limits of TR-A08: 160 and 4.000, the same in the form, the
--                          command and here), its column, whose it is (a person, OneJur's own work, or nobody yet), its
--                          day, where it came from (a case, a conversation, or the firm itself), the POP's run and step
--                          that made it with its day's code and rule, the task it waits for, the deadline it serves and
--                          the step of an area's script it is (once per case). An opportunity of the funnel as origin
--                          comes with the funnel's cards (F12), by the card's key.
--   work.task_checklist_items, work.task_comments   a task's checklist and its comments (the colleagues a comment
--                          names with @ are told on their bell).
--   work.task_proposals    a task OneJur proposes from a conversation (TR-A03), read by the person who asked for it,
--                          run by work.task_from_conversation on the interactive lane; a person applies it.
--   ai.document_reads      takes the reading pop (TR-033): the firm's written procedure a new POP starts from, read by
--                          the generic reading of F2 (task tarefas.pop.leitura). The list keeps every reading the
--                          migrations before this one left, so a later migration that adds one names them all again,
--                          this one included.

create table work.task_columns (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references core.firms (id) on delete cascade,
  name text not null,
  position int not null,
  stage text not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, org_id),
  constraint task_columns_name check (name = btrim(name) and char_length(name) between 2 and 40 and name !~ '[[:cntrl:]]'),
  constraint task_columns_stage check (stage in ('todo', 'doing', 'review', 'done')),
  constraint task_columns_position check (position between 1 and 8)
);
create index task_columns_org on work.task_columns (org_id, position);

create table work.pops (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references core.firms (id) on delete cascade,
  name text not null,
  trigger text not null,
  acts text[] not null default '{}',
  steps jsonb not null,
  created_by uuid references core.profiles (id) on delete set null,
  updated_by uuid references core.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  archived_at timestamptz,
  archived_by uuid references core.profiles (id) on delete set null,
  archive_reason text,
  unique (id, org_id),
  constraint pops_name check (name = btrim(name) and char_length(name) between 2 and 80 and name !~ '[[:cntrl:]]'),
  constraint pops_trigger check (trigger in ('deadline', 'case_opened', 'admission', 'exit', 'manual')),
  constraint pops_acts check ((trigger = 'deadline') = (cardinality(acts) > 0) and cardinality(acts) <= 40),
  -- The shape of the steps; what each step may say is the rule's (popStepsProblem), run by the command.
  constraint pops_steps check (
    jsonb_typeof(steps) = 'array' and jsonb_array_length(steps) between 1 and 30
    and not jsonb_path_exists(steps, 'strict $[*] ? (@.type() != "object")')
    and not jsonb_path_exists(steps,
      'lax $[*] ? (!exists(@.title) || !exists(@.offset) || !exists(@.who)
                   || @.title.type() != "string" || @.offset.type() != "string" || @.who.type() != "string")')
    and not jsonb_path_exists(steps,
      'lax $[*] ? (!(@.offset like_regex "^D[+-][0-9]{1,3}u?$")
                   || !(@.who like_regex "^(responsible|case_lawyer|function|person|applier|one)$"))')),
  constraint pops_archive check ((archived_at is null) = (archive_reason is null)
    and (archive_reason is null or char_length(archive_reason) between 3 and 300))
);
create index pops_org on work.pops (org_id) where archived_at is null;
create index pops_created_by on work.pops (created_by);
create index pops_updated_by on work.pops (updated_by);
create index pops_archived_by on work.pops (archived_by);
-- One POP in force for each event of one day (a case opened, an admission, an exit); a deadline's, one per act (the
-- command, since acts overlap).
create unique index pops_one_in_force on work.pops (org_id, trigger)
  where archived_at is null and trigger in ('case_opened', 'admission', 'exit');

create table work.pop_runs (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references core.firms (id) on delete cascade,
  pop_id uuid,
  trigger text not null,
  status text not null,
  case_id uuid,
  deadline_id uuid,
  -- The person of the team an admission or an exit is of (part pessoas: work.team_people, F11).
  team_person_id uuid,
  subject_type text,
  subject_id text,
  event_on date,
  starts_on date,
  ends_on date,
  rule_version text,
  tasks int not null default 0,
  failure text,
  by_one boolean not null default false,
  applied_by uuid references core.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  applied_at timestamptz,
  unique (id, org_id),
  foreign key (pop_id, org_id) references work.pops (id, org_id) on delete set null (pop_id),
  foreign key (case_id, org_id) references cases.cases (id, org_id) on delete cascade,
  foreign key (deadline_id, org_id) references lawsuits.deadlines (id, org_id) on delete cascade,
  constraint pop_runs_trigger check (trigger in ('deadline', 'case_opened', 'admission', 'exit', 'manual')),
  constraint pop_runs_status check (status in ('pending', 'applied', 'declined', 'failed')),
  constraint pop_runs_declined check (status <> 'declined' or (trigger = 'deadline' and deadline_id is not null)),
  constraint pop_runs_applied check ((status = 'applied') = (applied_at is not null)
    and (status <> 'applied' or rule_version is not null)),
  constraint pop_runs_failure check ((status = 'failed') = (failure is not null)
    and (failure is null or failure ~ '^[a-z_]{2,40}$')),
  constraint pop_runs_rule check (rule_version is null or rule_version ~ '^[a-z]+-v[0-9]+$'),
  constraint pop_runs_subject check ((subject_type is null) = (subject_id is null)
    and (subject_type is null or subject_type ~ '^[a-z_]{2,30}$')
    and (subject_id is null or char_length(subject_id) between 1 and 80)),
  constraint pop_runs_tasks check (tasks between 0 and 30)
);
-- One answer to each deadline; the case's opening once per case; an admission or an exit once per POP and person.
create unique index pop_runs_deadline on work.pop_runs (deadline_id) where deadline_id is not null;
create unique index pop_runs_case_opened on work.pop_runs (case_id) where trigger = 'case_opened';
create unique index pop_runs_team on work.pop_runs (pop_id, subject_type, subject_id)
  where trigger in ('admission', 'exit') and pop_id is not null;
create index pop_runs_case on work.pop_runs (case_id, org_id) where case_id is not null;
create index pop_runs_deadline_org on work.pop_runs (deadline_id, org_id) where deadline_id is not null;
create index pop_runs_pop on work.pop_runs (pop_id, org_id) where pop_id is not null;
create index pop_runs_pending on work.pop_runs (created_at) where status = 'pending';
create index pop_runs_applied_by on work.pop_runs (applied_by);

create table work.tasks (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references core.firms (id) on delete cascade,
  title text not null,
  notes text,
  column_id uuid not null,
  position double precision not null default 0,
  owner_id uuid references core.profiles (id) on delete set null,
  by_one boolean not null default false,
  own_work text,
  own_message text,
  due_on date,
  origin text not null,
  case_id uuid,
  conversation_id uuid,
  pop_run_id uuid,
  step_position int,
  offset_code text,
  rule_version text,
  waits_for uuid,
  deadline_id uuid,
  script_key text,
  done_at timestamptz,
  done_by uuid references core.profiles (id) on delete set null,
  created_by uuid references core.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, org_id),
  -- A column with tasks never leaves (TR-028).
  foreign key (column_id, org_id) references work.task_columns (id, org_id),
  foreign key (case_id, org_id) references cases.cases (id, org_id) on delete cascade,
  -- A conversation that is gone leaves its task as it was, of origin conversation.
  foreign key (conversation_id, org_id) references msg.conversations (id, org_id) on delete set null (conversation_id),
  foreign key (pop_run_id, org_id) references work.pop_runs (id, org_id) on delete set null (pop_run_id),
  foreign key (waits_for, org_id) references work.tasks (id, org_id) on delete set null (waits_for),
  foreign key (deadline_id, org_id) references lawsuits.deadlines (id, org_id) on delete set null (deadline_id),
  -- The limits of TR-A08, the same numbers as TASK_LIMITS in @onejur/rules/tarefa.
  constraint tasks_title check (title = btrim(title) and char_length(title) between 2 and 160 and title !~ '[[:cntrl:]]'),
  constraint tasks_notes check (notes is null or char_length(notes) between 1 and 4000),
  constraint tasks_origin check (origin in ('case', 'conversation', 'internal')
    and (origin <> 'case' or case_id is not null)
    and (origin <> 'internal' or (case_id is null and conversation_id is null))),
  -- OneJur's own work is nobody's task: the piece of a deadline, or telling the case's client.
  constraint tasks_one check ((by_one = (own_work is not null))
    and (own_work is null or own_work in ('piece', 'notify_client'))
    and (not by_one or owner_id is null)
    and ((own_work is not distinct from 'notify_client') = (own_message is not null))
    and (own_message is null or char_length(own_message) between 2 and 700)
    and (own_work is distinct from 'notify_client' or case_id is not null)),
  constraint tasks_offset check ((offset_code is null) = (rule_version is null)
    and (offset_code is null or offset_code ~ '^D[+-][0-9]{1,3}u?$')
    and (rule_version is null or rule_version ~ '^[a-z]+-v[0-9]+$')),
  constraint tasks_step check (step_position is null or step_position between 1 and 30),
  constraint tasks_script check (script_key is null or (case_id is not null and script_key ~ '^[a-z0-9_]{2,40}$')),
  constraint tasks_done check (done_by is null or done_at is not null),
  constraint tasks_due check (due_on is null or due_on between date '2019-01-01' and date '2100-12-31'),
  constraint tasks_waits check (waits_for is null or waits_for <> id)
);
create index tasks_board on work.tasks (org_id, column_id, position) where done_at is null;
create index tasks_done on work.tasks (org_id, done_at desc) where done_at is not null;
create index tasks_owner on work.tasks (owner_id, due_on) where done_at is null;
create index tasks_due on work.tasks (org_id, due_on) where done_at is null and due_on is not null;
create index tasks_case on work.tasks (case_id, org_id) where case_id is not null;
create index tasks_conversation on work.tasks (conversation_id, org_id) where conversation_id is not null;
create index tasks_deadline on work.tasks (deadline_id, org_id) where deadline_id is not null;
create index tasks_run on work.tasks (pop_run_id, org_id) where pop_run_id is not null;
create index tasks_waits_for on work.tasks (waits_for, org_id) where waits_for is not null;
create index tasks_column on work.tasks (column_id, org_id);
create index tasks_one_open on work.tasks (own_work, case_id) where by_one and done_at is null;
create index tasks_done_by on work.tasks (done_by);
create index tasks_created_by on work.tasks (created_by);
create unique index tasks_script on work.tasks (case_id, script_key) where script_key is not null;

create table work.task_checklist_items (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references core.firms (id) on delete cascade,
  task_id uuid not null,
  position int not null,
  text text not null,
  done_at timestamptz,
  done_by uuid references core.profiles (id) on delete set null,
  foreign key (task_id, org_id) references work.tasks (id, org_id) on delete cascade,
  constraint task_checklist_text check (text = btrim(text) and char_length(text) between 1 and 200 and text !~ '[[:cntrl:]]'),
  constraint task_checklist_position check (position between 1 and 30),
  constraint task_checklist_done check (done_by is null or done_at is not null)
);
create index task_checklist_task on work.task_checklist_items (task_id, org_id, position);
create index task_checklist_done_by on work.task_checklist_items (done_by);

create table work.task_comments (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references core.firms (id) on delete cascade,
  task_id uuid not null,
  author_id uuid references core.profiles (id) on delete set null,
  body text not null,
  mentions uuid[] not null default '{}',
  created_at timestamptz not null default now(),
  foreign key (task_id, org_id) references work.tasks (id, org_id) on delete cascade,
  constraint task_comments_body check (body = btrim(body) and char_length(body) between 1 and 2000),
  constraint task_comments_mentions check (cardinality(mentions) <= 10)
);
create index task_comments_task on work.task_comments (task_id, org_id, created_at);
create index task_comments_author on work.task_comments (author_id);

create table work.task_proposals (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null,
  conversation_id uuid not null,
  user_id uuid not null references core.profiles (id) on delete cascade,
  status text not null default 'waiting',
  result jsonb,
  code text,
  run_id uuid references ai.runs (id) on delete set null,
  asked_at timestamptz not null default now(),
  finished_at timestamptz,
  constraint task_proposals_conversation foreign key (conversation_id, org_id)
    references msg.conversations (id, org_id) on delete cascade,
  constraint task_proposals_status check (status in ('waiting', 'done', 'failed')),
  constraint task_proposals_result check ((status = 'done') = (result is not null)
    and (result is null or (jsonb_typeof(result) = 'object' and octet_length(result::text) <= 12000))),
  constraint task_proposals_code check (code is null or code ~ '^[a-z0-9_.-]{1,64}$'),
  constraint task_proposals_finished check ((status = 'waiting') = (finished_at is null))
);
create index task_proposals_user on work.task_proposals (user_id, conversation_id);
create index task_proposals_org on work.task_proposals (org_id, asked_at desc);
create index task_proposals_conversation on work.task_proposals (conversation_id, org_id);
create index task_proposals_run on work.task_proposals (run_id);
create index task_proposals_waiting on work.task_proposals (asked_at) where status = 'waiting';

alter table ai.document_reads
  drop constraint document_reads_reading,
  add constraint document_reads_reading check (reading in (
    'identity', 'address_proof', 'filing_receipt', 'case_cost', 'firm_paper', 'finance_document', 'invoice', 'pop'));

insert into ops.mark_sources (table_name, state, topic, firm_column, case_column, case_topic, reason, test_data) values
  ('work.task_columns', 'marks', 'tarefas', 'org_id', null, null, null, false),
  ('work.pops', 'marks', 'tarefas', 'org_id', null, null, null, false),
  ('work.pop_runs', 'marks', 'tarefas', 'org_id', 'case_id', 'acao', null, true),
  ('work.tasks', 'marks', 'tarefas', 'org_id', 'case_id', 'acao', null, true),
  ('work.task_checklist_items', 'marks', 'tarefas', 'org_id', null, null, null, true),
  ('work.task_comments', 'marks', 'tarefas', 'org_id', null, null, null, true),
  ('work.task_proposals', 'exempt', null, null, null, null,
   'The panel that asked for a proposal reads its own row until it comes; no card follows it.', false);

-- The board of every firm that exists: the four columns a firm starts with (the command that founds a firm seeds them
-- from now on, private.task_columns_seed).
insert into work.task_columns (org_id, name, position, stage)
select f.id, c.name, c.position, c.stage
from core.firms f
cross join (values ('A fazer', 1, 'todo'), ('Fazendo', 2, 'doing'), ('Revisão', 3, 'review'), ('Feito', 4, 'done'))
  as c (name, position, stage)
where not exists (select 1 from work.task_columns t where t.org_id = f.id);
