-- The firm's latest statements (FI-022), to who reads the books: each with its account, file, format and period, the
-- bank's balance and the gap the books had with it, how many lines came new, known and as possible repetitions, how
-- many wait for a person and how many OneJur is still deciding, and, for a PDF, whether it is being read, was read or
-- was refused and why; a statement removed says who removed it and why. The newest first, at most 40.
drop function if exists api.fin_statements();
create or replace function api.fin_statements()
returns table (
  id uuid,
  account_id uuid,
  account_name text,
  file_name text,
  format text,
  status text,
  starts_on text,
  ends_on text,
  bank_balance_cents bigint,
  bank_balance_on text,
  balance_gap_cents bigint,
  lines_new int,
  lines_known int,
  lines_repeated int,
  lines_waiting int,
  lines_working int,
  lines_by_one int,
  pdf_state text,
  pdf_problem text,
  pdf_gap_cents bigint,
  pdf_note text,
  imported_at timestamptz,
  imported_by_name text,
  removed_reason text,
  removed_by_name text
)
language sql stable security definer set search_path = ''
as $$
  select s.id, s.account_id, a.name, s.file_name, s.format, s.status, s.starts_on::text, s.ends_on::text, s.bank_balance_cents,
         s.bank_balance_on::text, s.balance_gap_cents, s.lines_new, s.lines_known, s.lines_repeated,
         coalesce(n.waiting, 0), coalesce(n.working, 0), coalesce(n.by_one, 0),
         s.pdf_state, s.pdf_problem, s.pdf_gap_cents, s.pdf_note, s.imported_at, pi.display_name, s.removed_reason,
         pr.display_name
  from fin.statements s
  join fin.accounts a on a.id = s.account_id
  left join core.profiles pi on pi.id = s.imported_by
  left join core.profiles pr on pr.id = s.removed_by
  left join lateral (
    select count(*) filter (where l.state = 'pending' and s.status = 'done'
                              and (l.repeat_of is not null or l.ai_asked or l.undone_at is not null))::int as waiting,
           count(*) filter (where l.state = 'pending'
                              and not (s.status = 'done'
                                       and (l.repeat_of is not null or l.ai_asked or l.undone_at is not null)))::int
             as working,
           count(*) filter (where l.state <> 'pending' and l.decided_by_one)::int as by_one
    from fin.statement_lines l where l.statement_id = s.id
  ) n on true
  where s.org_id = private.firm() and private.aal_ok() and private.finance_reads()
  order by s.imported_at desc, s.id
  limit 40
$$;
