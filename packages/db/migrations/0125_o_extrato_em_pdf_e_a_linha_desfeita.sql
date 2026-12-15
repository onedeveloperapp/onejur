-- 0125 · o extrato em pdf e a linha desfeita · onejur · 2026-12-15
-- Tabelas, colunas, índices e dados. Função, procedimento, gatilho e política vão nos arquivos que se reaplicam
-- (packages/db/README.md).

-- The statement and its conciliation (docs/PLANO.md F10; FI-014 to FI-022): what 0123 left to the part that imports
-- and conciliates.
--
--   fin.statements.decided_at       when the rule (conciliacao-v1) last went over the statement's lines, so the hourly
--                                   net knows a statement finished whose decision never ran (fin.decide_lines).
--   fin.statements.pdf_*            a statement sent as a PDF and read by the AI (FI-016): reading, read, or refused
--                                   with why (a code the screen says, the cents it was off by, the reading's note). A
--                                   refused one brings nothing and is set aside, so the same file may be tried again.
--   fin.statement_lines.undone_at   a line whose decision by OneJur a person undid: it waits for that person, and the
--                                   rule and the AI never decide it again.
alter table fin.statements
  add column decided_at timestamptz,
  add column pdf_state text,
  add column pdf_problem text,
  add column pdf_gap_cents bigint,
  add column pdf_note text,
  add constraint statements_pdf check (
    (pdf_state is null) = (format <> 'pdf')
    and (pdf_state is null or pdf_state in ('reading', 'read', 'refused'))
    and ((pdf_state is not distinct from 'refused') = (pdf_problem is not null))
    and (pdf_problem is null or pdf_problem ~ '^[a-z][a-z_]{1,39}$')
    and (pdf_gap_cents is null or pdf_problem is not null)
    and (pdf_note is null or char_length(pdf_note) <= 300));
create index statements_undecided on fin.statements (imported_at) where status = 'done' and decided_at is null;
create index statements_pdf_reading on fin.statements (imported_at) where pdf_state = 'reading';

alter table fin.statement_lines add column undone_at timestamptz;
create index statement_lines_unasked on fin.statement_lines (statement_id)
  where state = 'pending' and not ai_asked and repeat_of is null and undone_at is null;
