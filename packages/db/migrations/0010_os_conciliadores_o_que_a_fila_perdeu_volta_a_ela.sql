-- 0010 · os conciliadores: o que a fila perdeu volta a ela · principal · 2026-12-09
-- Tabelas, colunas, índices e dados. Função, procedimento, gatilho e política vão nos arquivos que se reaplicam
-- (packages/db/README.md).


-- The queue is never the truth (rule 6; docs/PLANO.md 4.5): each kind by event (E) or by a stored instant (I) names
-- the set query that asks again, from the domain's own rows, what is due and has no job, and enqueues it. A kind by
-- event is asked once an hour (ops.reconcile, one job per kind); a kind by instant at every tick, one probe of a
-- partial index. A periodic kind (P) has its schedule instead.
alter table ops.job_kinds
  add column trigger text not null default 'E',
  add column reconciler regprocedure,
  add constraint job_kinds_trigger check (trigger in ('E', 'I', 'P'));

-- Whether a subject has a job, in any state (a dead one waits for the operator, never for the net).
create index jobs_subject on ops.jobs (kind, key);

-- A file's facts the nets read: the person said the bytes were sent (the measure is due), and the instant a kept file
-- of a purpose that takes files back is due to be taken back (cleared when something names it).
alter table docs.files
  add column finished_at timestamptz,
  add column take_back_at timestamptz,
  add constraint files_take_back check (take_back_at is null or state = 'stored');
create index files_finished on docs.files (finished_at) where state = 'reserved' and finished_at is not null;
create index files_take_back on docs.files (take_back_at) where state = 'stored' and take_back_at is not null;

-- What a notice's e-mail is written from lives on the notice, so a send whose job was lost is written again from the
-- row alone. Ids and numbers, never a person's data (the same rule as a job's payload).
alter table ops.outbound_notices add column params jsonb not null default '{}'::jsonb;
create index outbound_notices_reserved on ops.outbound_notices (reserved_at) where state = 'reserved';
