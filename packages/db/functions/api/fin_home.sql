-- The books' home (FI-077), to who reads the books, in one read: four numbers, each against the same days of the month
-- before (the balance of the accounts, the month's income and expenses by the day of the cash, and the clients' money
-- in the accounts), the comparison null where those days come before the books' first day (a balance on a day before
-- it, or a span that starts before it): a month the books never counted is no zero; each account with what the books
-- keep of it (its balance, the lines of its statement that wait, its last statement's day and the gap with the bank,
-- or that it matches); and the eight latest entries, OneJur's marked. What waits in the books comes from
-- api.my_attention, with the rest of what waits for the person. Null with the books closed or below the level that
-- reads them.
create or replace function api.fin_home() returns jsonb
language plpgsql stable security definer set search_path = ''
as $$
declare
  firm uuid := private.firm();
  today date := private.brasilia_today();
  month_start date := date_trunc('month', today)::date;
  prev_start date := (date_trunc('month', today) - interval '1 month')::date;
  prev_same date := least((prev_start + (today - month_start))::date, (month_start - 1));
  opened date;
begin
  if firm is null or not private.aal_ok() or not private.finance_reads() then
    return null;
  end if;
  opened := private.finance_opened_on(firm);
  if opened is null then
    return null;
  end if;
  return jsonb_build_object(
    'opened_on', opened,
    'numbers', (
      select jsonb_build_object(
        'balance', coalesce(sum(a.opening_cents) filter (where a.archived_at is null), 0)
                   + coalesce((select sum(e.cents) from fin.entries e join fin.accounts x on x.id = e.account_id
                               where e.org_id = firm and e.cancelled_at is null and x.archived_at is null), 0),
        'balance_before', case when prev_same >= opened then
                   coalesce(sum(a.opening_cents) filter (where a.archived_at is null), 0)
                   + coalesce((select sum(e.cents) from fin.entries e join fin.accounts x on x.id = e.account_id
                               where e.org_id = firm and e.cancelled_at is null and x.archived_at is null
                                 and e.occurred_on <= prev_same), 0) end,
        'income', coalesce((select sum(e.cents) from fin.entries e
                            where e.org_id = firm and e.cancelled_at is null and e.kind = 'income'
                              and e.occurred_on between month_start and today), 0),
        'income_before', case when prev_start >= opened then
                         coalesce((select sum(e.cents) from fin.entries e
                                   where e.org_id = firm and e.cancelled_at is null and e.kind = 'income'
                                     and e.occurred_on between prev_start and prev_same), 0) end,
        'expense', coalesce((select -sum(e.cents) from fin.entries e
                             where e.org_id = firm and e.cancelled_at is null and e.kind = 'expense'
                               and e.occurred_on between month_start and today), 0),
        'expense_before', case when prev_start >= opened then
                          coalesce((select -sum(e.cents) from fin.entries e
                                    where e.org_id = firm and e.cancelled_at is null and e.kind = 'expense'
                                      and e.occurred_on between prev_start and prev_same), 0) end,
        'client_money', coalesce((select sum(e.cents) from fin.entries e
                                  where e.org_id = firm and e.cancelled_at is null and e.kind = 'client_money'), 0),
        'client_money_before', case when prev_same >= opened then
                               coalesce((select sum(e.cents) from fin.entries e
                                         where e.org_id = firm and e.cancelled_at is null and e.kind = 'client_money'
                                           and e.occurred_on <= prev_same), 0) end)
      from fin.accounts a where a.org_id = firm),
    'accounts_ever', exists (select 1 from fin.accounts a where a.org_id = firm),
    'accounts', coalesce((
      select jsonb_agg(jsonb_build_object('id', a.id, 'kind', a.kind, 'name', a.name, 'institution', a.institution,
                                          'number_tail', a.number_tail,
                                          'balance_cents', coalesce(s.balance_cents, a.opening_cents),
                                          'lines_waiting', coalesce(s.lines_waiting, 0),
                                          'last_statement_on', s.last_statement_on,
                                          'bank_balance_on', s.bank_balance_on, 'gap_cents', s.gap_cents)
                       order by a.name)
      from fin.accounts a left join fin.account_state s on s.account_id = a.id
      where a.org_id = firm and a.archived_at is null), '[]'::jsonb),
    'latest', coalesce((
      select jsonb_agg(l order by l.occurred_on desc, l.created_at desc)
      from (
        select e.id, e.kind, e.cents, e.occurred_on, e.created_at, e.counterparty, e.description, e.by_one,
               c.name as category, a.name as account, e.transfer_id
        from fin.entries e
        join fin.accounts a on a.id = e.account_id
        left join fin.categories c on c.id = e.category_id
        where e.org_id = firm and e.cancelled_at is null
        order by e.occurred_on desc, e.created_at desc
        limit 8
      ) l), '[]'::jsonb));
end
$$;
