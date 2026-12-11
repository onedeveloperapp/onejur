-- 0029 · o que o onejur decide sozinho e as aprovacoes · onejur · 2026-12-11
-- Tabelas, colunas, índices e dados. Função, procedimento, gatilho e política vão nos arquivos que se reaplicam
-- (packages/db/README.md).
--
-- What OneJur decides alone in each firm, and the answers of the AI that wait for a person (docs/PLANO.md F2; parity
-- IA-014 to IA-021). By default OneJur decides and records each decision (the owner, 2026-10-14); who decides for
-- the firm chooses, decision by decision, to have a person check a share of them or decide every one.
--
--   ai.tasks              gains the operator's ceiling (autonomous, sampled with its share, or approval: the
--                         strictest of the ceiling and the firm's choice holds), whether an answer may be sent back
--                         with what to change (revisable), the functions of a firm that decide its answers, and the
--                         kind of work its domain enqueues once one is decided.
--   ai.autonomy_decisions the catalog of the decisions (25 today, a seed), each with its stage, its order, the task
--                         that takes it when an AI answer does, the modes it allows, the module it belongs to and
--                         whether it is a lawyer's own act; the operator holds one for every firm when its measure
--                         falls (a person decides it everywhere until released; the firm's choice is kept).
--   ai.firm_autonomy      each firm's choice, decision by decision, with the share checked; a decision with no row
--                         follows the catalog's default.
--   ai.approvals          one row per answer that waits for a person, decided once by the functions the task named
--                         when it entered (approved as it came or corrected, rejected with the reason, returned with
--                         what to change, or withdrawn when its subject no longer waits for it). The answer stays in
--                         the run while it waits; the approved one lives in final_output until the guard of ai.runs.
--   ai.runs               gains replay_of: a new reservation answered by an earlier run of the same content is a run
--                         of its own, at no cost, so the decision of its firm applies to it as to any other.
--   ops.attention_due     gains for_functions: a line that waits for the functions a row names (an approval, for
--                         who its task names), kept when the hourly check opens what a command missed.

alter table ai.tasks
  add column ceiling text not null default 'autonomous',
  add column ceiling_percent int,
  add column revisable boolean not null default false,
  add column approver_functions core.firm_function[] not null
    default array['socio', 'advogado']::core.firm_function[],
  add column on_decided text,
  add constraint tasks_ceiling check (ceiling in ('autonomous', 'sampled', 'approval')),
  add constraint tasks_ceiling_percent check (
    (ceiling = 'sampled') = (ceiling_percent is not null) and (ceiling_percent is null or ceiling_percent between 1 and 100)
  ),
  add constraint tasks_approvers check (cardinality(approver_functions) > 0),
  add constraint tasks_on_decided check (on_decided is null or on_decided ~ '^[a-z]+[.][a-z_]+$');

create table ai.autonomy_decisions (
  key text primary key,
  stage text not null,
  position int not null,
  task text references ai.tasks (key),
  modes text[] not null,
  default_mode text not null default 'auto',
  module_key text references ref.modules (key),
  lawyer_act boolean not null default false,
  held boolean not null default false,
  held_note text,
  held_at timestamptz,
  held_by uuid references core.profiles (id) on delete set null,
  constraint autonomy_decisions_key check (key ~ '^[a-z][a-z_]{2,40}$'),
  constraint autonomy_decisions_stage check (
    stage in ('atendimento', 'documentos', 'processos', 'protocolo', 'publicacoes', 'resultado', 'financeiro', 'biblioteca')
  ),
  constraint autonomy_decisions_modes check (
    cardinality(modes) > 0 and modes <@ array['auto', 'sampled', 'approval'] and 'approval' = any (modes)
  ),
  constraint autonomy_decisions_default check (default_mode = any (modes)),
  constraint autonomy_decisions_held check (
    (held and held_at is not null and char_length(btrim(held_note)) between 8 and 500)
    or (not held and held_note is null and held_at is null and held_by is null)
  )
);
create unique index autonomy_decisions_task on ai.autonomy_decisions (task) where task is not null;

create table ai.firm_autonomy (
  org_id uuid not null references core.firms (id) on delete cascade,
  decision text not null references ai.autonomy_decisions (key),
  mode text not null,
  sample_percent int not null default 20,
  changed_by uuid references core.profiles (id) on delete set null,
  changed_at timestamptz not null default now(),
  primary key (org_id, decision),
  constraint firm_autonomy_mode check (mode in ('auto', 'sampled', 'approval')),
  constraint firm_autonomy_sample check (sample_percent between 1 and 100)
);

create table ai.approvals (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references core.firms (id) on delete cascade,
  run_id uuid not null unique references ai.runs (id) on delete cascade,
  task text not null references ai.tasks (key),
  decision text references ai.autonomy_decisions (key),
  case_id uuid,
  subject_type text,
  subject_id text,
  approver_functions core.firm_function[] not null,
  status text not null default 'pending',
  final_output jsonb,
  edited boolean not null default false,
  decided_auto boolean not null default false,
  decided_by uuid references core.profiles (id) on delete set null,
  decided_at timestamptz,
  decision_note text,
  created_at timestamptz not null default now(),
  constraint approvals_status check (status in ('pending', 'approved', 'rejected', 'returned', 'withdrawn')),
  constraint approvals_decided check ((status = 'pending') = (decided_at is null)),
  constraint approvals_output check (final_output is null or (status = 'approved' and jsonb_typeof(final_output) = 'object')),
  constraint approvals_note check (decision_note is null or char_length(decision_note) between 1 and 2000),
  constraint approvals_approvers check (cardinality(approver_functions) > 0),
  constraint approvals_subject check ((subject_type is null) = (subject_id is null))
);
create index approvals_pending on ai.approvals (org_id, created_at) where status = 'pending';
create index approvals_org on ai.approvals (org_id, created_at desc);
create index approvals_case on ai.approvals (case_id) where case_id is not null;
create index approvals_decided_by on ai.approvals (decided_by) where decided_by is not null;
create index approvals_output on ai.approvals (decided_at) where final_output is not null;

alter table ai.runs add column replay_of uuid references ai.runs (id) on delete set null;
create index runs_replay_of on ai.runs (replay_of) where replay_of is not null;

alter type ops.attention_due add attribute for_functions core.firm_function[];

insert into ops.mark_sources (table_name, state, topic, firm_column, reason) values
  ('ai.autonomy_decisions', 'reference', null, null, null),
  ('ai.firm_autonomy', 'marks', 'autonomia', 'org_id', null),
  ('ai.approvals', 'marks', 'atencao', 'org_id', null);
