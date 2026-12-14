-- 0112 · os prazos em aberto do sistema anterior · onejur · 2026-12-14
-- Tabelas, colunas, índices e dados. Função, procedimento, gatilho e política vão nos arquivos que se reaplicam
-- (packages/db/README.md).


-- The open deadlines a firm brings from the system it used before (docs/PLANO.md F6; parity TB-044; the canvas
-- "Prazos em aberto do sistema anterior", M7 item J, the owner on 2026-12-05): its spreadsheet is read in the browser,
-- the import's rule says what each line comes to over what the firm already has, and the lines go to the queue of
-- deadlines, each to be confirmed by who looks after them.
--
--   lawsuits.deadlines  gains previous_due_on, the day the previous system gave a deadline brought from it (kept
--                       beside OneJur's own count, never later than the day it waits by); the trigger previous_system,
--                       a deadline brought with no start or no act of a known term, never counted, its day the old
--                       one; and may_repeat, the deadline of its lawsuit a business day near it, told in other words,
--                       that it may repeat (said, never dropped).
--   ops.import_batches  takes the kind deadlines and the version of the rule a batch was decided by.
--   ops.import_rows     takes the outcomes of a line of deadlines (queued, already, past) and the deadline it wrote or
--                       found.
alter table lawsuits.deadlines
  add column previous_due_on date,
  add column may_repeat uuid,
  alter column days drop not null,
  drop constraint deadlines_days,
  drop constraint deadlines_trigger,
  add constraint deadlines_trigger check (trigger in ('publication', 'day', 'previous_system')),
  -- A deadline of the previous system has no term of its own to count; every other one has its days.
  add constraint deadlines_days check ((trigger = 'previous_system' and days is null)
    or (trigger <> 'previous_system' and days is not null and days between 1 and 365)),
  add constraint deadlines_previous check (
    (previous_due_on is null or (origin = 'import' and previous_due_on between date '2019-01-01' and date '2100-12-31'))
    and (trigger <> 'previous_system' or previous_due_on is not null)
    and (may_repeat is null or (previous_due_on is not null and may_repeat <> id))),
  add constraint deadlines_may_repeat foreign key (may_repeat, org_id)
    references lawsuits.deadlines (id, org_id) on delete set null (may_repeat);
create index deadlines_may_repeat on lawsuits.deadlines (may_repeat, org_id) where may_repeat is not null;
create index deadlines_brought on lawsuits.deadlines (org_id) where previous_due_on is not null;

alter table ops.import_batches
  add column rule text,
  drop constraint import_batches_kind,
  add constraint import_batches_kind check (kind in ('portfolio', 'deadlines')),
  add constraint import_batches_rule check (rule is null or rule ~ '^[a-z][a-z0-9-]{1,30}$');

alter table ops.import_rows
  add column deadline_id uuid,
  drop constraint import_rows_outcome,
  add constraint import_rows_outcome check (outcome in ('pending', 'created', 'exists', 'refused', 'kept', 'reverted',
    'queued', 'already', 'past')),
  add constraint import_rows_deadline foreign key (deadline_id, org_id)
    references lawsuits.deadlines (id, org_id) on delete set null (deadline_id);
create index import_rows_deadline on ops.import_rows (deadline_id) where deadline_id is not null;
