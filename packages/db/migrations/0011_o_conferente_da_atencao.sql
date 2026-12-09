-- 0011 · o conferente da atenção · principal · 2026-12-09
-- Tabelas, colunas, índices e dados. Função, procedimento, gatilho e política vão nos arquivos que se reaplicam
-- (packages/db/README.md).


-- The hourly check of what waits for a person (docs/PLANO.md 4.2: one set predicate per kind, for every firm at
-- once, never one firm at a time). The command that owns the fact opens and closes the row; each kind of attention
-- also names the function that answers, from the domain's own rows, every subject that should be open now, and the
-- check (ops.attention_reconcile) opens what is missing, closes what no longer waits and corrects what changed.
-- Because a kind names a function, kinds are declared in the seeds of their domain, which run after the functions,
-- never in a numbered migration.
alter table ref.attention_kinds add column predicate regprocedure;

-- What a predicate answers, one row per subject that should be open: the shape is the type, so a predicate that
-- forgets a column does not compile.
create type ops.attention_due as (
  org_id uuid,
  subject_type text,
  subject_id text,
  case_id uuid,
  for_user uuid,
  shows_from timestamptz,
  due_at timestamptz,
  late_at timestamptz,
  detail jsonb
);
