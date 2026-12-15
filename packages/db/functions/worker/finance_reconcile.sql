-- The books' nightly check (fin.reconcile; docs/PLANO.md 4.2, rule 11): every account's state (fin.account_state) is
-- written again from its entries and statements (private.finance_account_refresh) and what had drifted from them is
-- counted and, past the setting alert_finance_reconciled, said to the operator as the other checks say theirs; and
-- every person's client state is written again (private.finance_people_overdue), since time alone makes a bill late.
-- Counts only, never a value. Answers the counts.
create or replace function worker.finance_reconcile() returns jsonb
language plpgsql volatile security definer set search_path = ''
as $$
declare
  a record;
  before_state text;
  after_state text;
  v_accounts int := 0;
  v_drifted int := 0;
  v_people int;
begin
  for a in select x.id from fin.accounts x order by x.id loop
    select concat_ws('|', s.balance_cents, s.client_money_cents, s.lines_waiting, s.last_statement_on,
                     s.bank_balance_cents, s.bank_balance_on, s.gap_cents)
      into before_state from fin.account_state s where s.account_id = a.id;
    perform private.finance_account_refresh(a.id);
    select concat_ws('|', s.balance_cents, s.client_money_cents, s.lines_waiting, s.last_statement_on,
                     s.bank_balance_cents, s.bank_balance_on, s.gap_cents)
      into after_state from fin.account_state s where s.account_id = a.id;
    v_accounts := v_accounts + 1;
    if before_state is distinct from after_state then
      v_drifted := v_drifted + 1;
    end if;
  end loop;
  v_people := private.finance_people_overdue(null, null);
  if v_drifted > 0 then
    perform private.alert_count('finance_reconciled', 'fin.account_state', format('contas %s', v_drifted));
  end if;
  return jsonb_build_object('accounts', v_accounts, 'drifted', v_drifted, 'people', v_people);
end
$$;
