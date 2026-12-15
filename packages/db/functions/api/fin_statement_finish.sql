-- Who enters in the books finishes a statement whose lines all arrived (FI-014, FI-020): it is done, the books' balance
-- on the bank's day is compared with the bank's, the account is written again and OneJur's decision of its lines is
-- enqueued in the same transaction (private.finance_statement_close). On the record with the statement's counts.
-- Answers the counts and the gap with the bank (null when the file said no balance).
create or replace function api.fin_statement_finish(p_statement uuid) returns jsonb
language plpgsql volatile security definer set search_path = ''
as $$
declare
  firm uuid := private.finance_guard('operate');
  s fin.statements;
begin
  select * into s from fin.statements x where x.id = p_statement and x.org_id = firm for update;
  if not found then
    raise exception 'not_found' using errcode = 'P0002';
  end if;
  if s.format = 'pdf' then
    raise exception 'statement_closed' using errcode = '22023';
  end if;
  if s.status = 'open' then
    perform private.finance_statement_close(s.id);
    perform private.record_audit('fin.statement_imported', firm, 'fin_statement', s.id::text,
      jsonb_build_object('new', s.lines_new, 'known', s.lines_known, 'repeated', s.lines_repeated));
  elsif s.status = 'removed' then
    raise exception 'statement_closed' using errcode = '22023';
  end if;
  select * into s from fin.statements x where x.id = p_statement;
  return jsonb_build_object('new', s.lines_new, 'known', s.lines_known, 'repeated', s.lines_repeated,
    'gap_cents', s.balance_gap_cents, 'bank_balance_on', s.bank_balance_on);
end
$$;
