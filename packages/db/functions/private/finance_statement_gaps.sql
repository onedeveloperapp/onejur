-- What the books say of an account against its bank (FI-020), written again after its entries move: the account's
-- state (private.finance_account_refresh) and, on each statement of the account that brought the bank's balance, the
-- books' balance on the bank's day less the bank's, zero when they agree.
create or replace function private.finance_statement_gaps(p_account uuid) returns void
language plpgsql volatile security definer set search_path = ''
as $$
begin
  perform private.finance_account_refresh(p_account);
  update fin.statements s
  set balance_gap_cents = a.opening_cents
        + coalesce((select sum(e.cents) from fin.entries e
                    where e.account_id = a.id and e.cancelled_at is null and e.occurred_on <= s.bank_balance_on), 0)
        - s.bank_balance_cents
  from fin.accounts a
  where s.account_id = p_account and a.id = s.account_id and s.status = 'done' and s.bank_balance_on is not null
    and s.balance_gap_cents is distinct from (
      a.opening_cents
        + coalesce((select sum(e.cents) from fin.entries e
                    where e.account_id = a.id and e.cancelled_at is null and e.occurred_on <= s.bank_balance_on), 0)
        - s.bank_balance_cents);
end
$$;
