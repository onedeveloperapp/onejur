-- A statement whose lines all arrived is done (FI-014, FI-020): the books' balance of its account on the bank's day is
-- compared with the bank's (the gap kept on the statement and, with the account's state, on fin.account_state), the
-- account is no longer late, and the rule's decision of its lines is enqueued in the same transaction
-- (fin.decide_lines, keyed by the statement). Shared by the person's finish and the PDF the AI read.
create or replace function private.finance_statement_close(p_statement uuid) returns void
language plpgsql volatile security definer set search_path = ''
as $$
declare
  s fin.statements;
begin
  update fin.statements set status = 'done', decided_at = null
  where id = p_statement and status = 'open'
  returning * into s;
  if not found then
    return;
  end if;
  perform private.finance_statement_gaps(s.account_id);
  perform private.attention_close('fin.extrato_atrasado', s.org_id, 'account', s.account_id::text);
  perform private.enqueue('fin.decide_lines', s.id::text, s.org_id);
end
$$;
