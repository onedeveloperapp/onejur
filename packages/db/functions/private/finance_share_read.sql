-- A debit of the statement the conciliation read as a client's part passed on (FI-060, step 1 of conciliacao-v1), its
-- entry already written by the conciliation (p_entry, a client's money going out). What it does, in the conciliation's
-- transaction: the part, owed, is recorded as paid by OneJur on the line's day with that entry (cancelling the entry
-- undoes it, private.finance_money_entry_cancelled); nothing waits of it any more; its statement of account is owed
-- (private.finance_share_statement, issued as the firm lets OneJur); on the ledger (fin.transfer_read) and the case's
-- timeline. A part that is not owed, or an entry that is not a client's money going out of the part's firm, raises
-- not_owed, and the conciliation leaves the line to a person.
create or replace function private.finance_share_read(p_share uuid, p_line uuid, p_entry uuid) returns void
language plpgsql volatile security definer set search_path = ''
as $$
declare
  s fin.shares;
  e fin.entries;
  l fin.statement_lines;
begin
  select * into s from fin.shares where id = p_share for update;
  select * into e from fin.entries where id = p_entry and cancelled_at is null;
  select * into l from fin.statement_lines where id = p_line;
  if s.id is null or e.id is null or l.id is null or s.status <> 'owed' or e.org_id <> s.org_id
     or l.org_id <> s.org_id or e.kind <> 'client_money' or e.cents >= 0 then
    raise exception 'not_owed' using errcode = '22023';
  end if;
  update fin.shares set status = 'paid', paid_on = l.posted_on, paid_by = null, paid_by_one = true,
    paid_entry_id = e.id
  where id = s.id;
  perform private.finance_share_lines(s.id);
  perform private.finance_share_statement(s.id);
  perform private.record_work('fin.transfer_read', s.org_id, s.case_id, 'share', s.id::text);
  perform private.record_audit('fin.transfer_read', s.org_id, 'share', s.id::text,
    jsonb_build_object('line', l.id, 'cents', s.payable_cents));
  perform private.record_event('case', s.case_id::text, s.org_id, 'case.money_transferred',
    jsonb_build_object('share', s.id, 'by_one', true));
end
$$;
