-- The list of a month of a firm's books (FI-072; the rule fechamento-do-mes-v1 decides on it): how many lines of the
-- month's statements wait for a decision, how many accounts that have statements (a bank, a card, a receiving account,
-- a custody; never the cash) have none up to the month's last day, and how many of a client's money that came in during
-- the month wait to be set apart (in an account of the firm's own, never a custody). Counts only; the green is the
-- rule's. Internal: the report, the person's closing and OneJur's on the 25th read it.
create or replace function private.finance_month_check(p_org uuid, p_month date) returns jsonb
language sql stable security definer set search_path = ''
as $$
  with m as (
    select date_trunc('month', p_month)::date as first,
           (date_trunc('month', p_month) + interval '1 month - 1 day')::date as last
  )
  select jsonb_build_object(
    'lines', (
      select count(*)::int from fin.statement_lines l
      join fin.statements s on s.id = l.statement_id
      cross join m
      where l.org_id = p_org and l.state = 'pending' and s.status <> 'removed' and l.posted_on between m.first and m.last),
    'accounts', (
      select count(*)::int from fin.accounts a
      cross join m
      where a.org_id = p_org and a.archived_at is null and a.kind in ('bank', 'card', 'receiving', 'custody')
        and coalesce((select max(coalesce(s.ends_on, s.bank_balance_on, (s.imported_at at time zone 'America/Sao_Paulo')::date))
                      from fin.statements s where s.account_id = a.id and s.status <> 'removed'),
                     date '1900-01-01') < m.last),
    'apart', (
      select count(*)::int from fin.entries e
      join fin.accounts a on a.id = e.account_id
      cross join m
      where e.org_id = p_org and e.kind = 'client_money' and e.cents > 0 and e.cancelled_at is null
        and e.apart_at is null and a.kind <> 'custody' and e.occurred_on between m.first and m.last))
$$;
