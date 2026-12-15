-- What the books keep of an account (fin.account_state, E6; FI-006, FI-020): its balance (the first day's plus every
-- entry not cancelled), the client's money in it (FI-011), how many lines of its statements wait, the last day of a
-- statement and, from the latest statement that brought the bank's balance, what the books said of the account on the
-- bank's day against it. Written by every command that moves an account, in its transaction; the nightly check
-- (fin.reconcile) runs it again for every account and counts what drifted.
create or replace function private.finance_account_refresh(p_account uuid) returns void
language plpgsql volatile security definer set search_path = ''
as $$
declare
  a fin.accounts;
  last_bank record;
begin
  select * into a from fin.accounts where id = p_account;
  if not found then
    return;
  end if;
  select s.bank_balance_cents, s.bank_balance_on into last_bank
  from fin.statements s
  where s.account_id = a.id and s.status <> 'removed' and s.bank_balance_on is not null
  order by s.bank_balance_on desc, s.imported_at desc
  limit 1;
  insert into fin.account_state as st (account_id, org_id, balance_cents, client_money_cents, lines_waiting,
                                       last_statement_on, bank_balance_cents, bank_balance_on, gap_cents, updated_at)
  select a.id, a.org_id,
    a.opening_cents + coalesce((select sum(e.cents) from fin.entries e
                                where e.account_id = a.id and e.cancelled_at is null), 0),
    coalesce((select sum(e.cents) from fin.entries e
              where e.account_id = a.id and e.cancelled_at is null and e.kind = 'client_money'), 0),
    (select count(*)::int from fin.statement_lines l
     join fin.statements s on s.id = l.statement_id
     where l.account_id = a.id and l.state = 'pending' and s.status <> 'removed'),
    (select max(coalesce(s.ends_on, s.bank_balance_on)) from fin.statements s
     where s.account_id = a.id and s.status <> 'removed'),
    last_bank.bank_balance_cents, last_bank.bank_balance_on,
    case when last_bank.bank_balance_on is not null then
      a.opening_cents + coalesce((select sum(e.cents) from fin.entries e
                                  where e.account_id = a.id and e.cancelled_at is null
                                    and e.occurred_on <= last_bank.bank_balance_on), 0)
      - last_bank.bank_balance_cents
    end,
    now()
  on conflict (account_id) do update
  set balance_cents = excluded.balance_cents, client_money_cents = excluded.client_money_cents,
      lines_waiting = excluded.lines_waiting, last_statement_on = excluded.last_statement_on,
      bank_balance_cents = excluded.bank_balance_cents, bank_balance_on = excluded.bank_balance_on,
      gap_cents = excluded.gap_cents, updated_at = excluded.updated_at
  where (st.balance_cents, st.client_money_cents, st.lines_waiting, st.last_statement_on, st.bank_balance_cents,
         st.bank_balance_on, st.gap_cents)
        is distinct from
        (excluded.balance_cents, excluded.client_money_cents, excluded.lines_waiting, excluded.last_statement_on,
         excluded.bank_balance_cents, excluded.bank_balance_on, excluded.gap_cents);
end
$$;
