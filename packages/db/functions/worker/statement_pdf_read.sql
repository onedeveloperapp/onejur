-- What came of the AI's reading of a statement sent as a PDF (FI-016), applied in the transaction that ends the job.
-- Read: only what the rule kept, which adds up to what the document prints (readStatementPdfOutput in TypeScript),
-- goes in as an OFX's lines do (private.finance_lines_insert), with the period and the bank's closing balance, and the
-- statement is done (private.finance_statement_close: the gap, the account, the rule's decision enqueued). Refused:
-- nothing goes in; the statement is set aside with why (a code the screen says, how many cents it was off, the
-- reading's note), so the same file may be tried again or its OFX imported. On the record either way. Answers the state.
create or replace function worker.statement_pdf_read(
  p_statement uuid,
  p_run uuid,
  p_problem text,
  p_gap bigint,
  p_read jsonb
) returns text
language plpgsql volatile security definer set search_path = ''
as $$
declare
  s fin.statements;
  counts jsonb;
begin
  select * into s from fin.statements x
  where x.id = p_statement and x.format = 'pdf' and x.pdf_state = 'reading' and x.status = 'open'
  for update;
  if not found then
    return 'gone';
  end if;
  if p_problem is not null then
    update fin.statements
    set status = 'removed', removed_at = now(), pdf_state = 'refused',
        pdf_problem = case when p_problem ~ '^[a-z][a-z_]{1,39}$' then p_problem else 'reading_failed' end,
        pdf_gap_cents = p_gap,
        pdf_note = nullif(left(btrim(coalesce(p_read ->> 'note', '')), 300), '')
    where id = s.id;
    perform private.record_audit('fin.statement_pdf_refused', s.org_id, 'fin_statement', s.id::text,
      jsonb_strip_nulls(jsonb_build_object('problem', p_problem, 'run', p_run)));
    return 'refused';
  end if;
  update fin.statements
  set starts_on = nullif(p_read ->> 'starts_on', '')::date,
      ends_on = nullif(p_read ->> 'ends_on', '')::date,
      bank_balance_cents = case when nullif(p_read ->> 'balance_on', '') is not null
                                then (p_read ->> 'balance_cents')::bigint end,
      bank_balance_on = nullif(p_read ->> 'balance_on', '')::date,
      pdf_state = 'read',
      pdf_note = nullif(left(btrim(coalesce(p_read ->> 'note', '')), 300), '')
  where id = s.id;
  counts := private.finance_lines_insert(s.id, coalesce(p_read -> 'lines', '[]'::jsonb));
  perform private.finance_statement_close(s.id);
  perform private.record_audit('fin.statement_pdf_read', s.org_id, 'fin_statement', s.id::text,
    counts || jsonb_build_object('run', p_run));
  return 'read';
end
$$;
