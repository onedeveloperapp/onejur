-- A month's budget against what came (FI-070), managerial: each category budgeted with what was planned and what the
-- month's entries came to by competence, both positive; what came of a category with no budget, income and expense;
-- and what a bill's payment paid above it (fines and interest), which no budget plans and counts outside. Internal:
-- api.fin_report reads it.
create or replace function private.finance_budget_lines(p_org uuid, p_month date) returns jsonb
language sql stable security definer set search_path = ''
as $$
  with m as (
    select date_trunc('month', p_month)::date as first,
           (date_trunc('month', p_month) + interval '1 month - 1 day')::date as last
  ),
  paid as (
    select p.entry_id, sum(p.extra_cents)::bigint as extra
    from fin.bill_payments p
    where p.org_id = p_org and p.undone_at is null
    group by p.entry_id
  ),
  live as (
    select e.category_id, e.cents, least(coalesce(p.extra, 0), abs(e.cents)) as extra
    from fin.entries e
    cross join m
    left join paid p on p.entry_id = e.id
    where e.org_id = p_org and e.cancelled_at is null and e.category_id is not null
      and e.kind in ('income', 'expense', 'partner') and e.competence_on between m.first and m.last
  ),
  actual as (
    select l.category_id, abs(sum(l.cents - sign(l.cents)::bigint * l.extra))::bigint as cents
    from live l group by l.category_id
  ),
  late as (
    select coalesce(sum(l.extra) filter (where l.cents > 0), 0)::bigint as income,
           coalesce(sum(l.extra) filter (where l.cents < 0), 0)::bigint as expense
    from live l
  ),
  planned as (
    select b.category_id, b.cents from fin.budgets b cross join m where b.org_id = p_org and b.month = m.first
  )
  select jsonb_build_object(
    'rows', coalesce((
      select jsonb_agg(jsonb_build_object('category_id', c.id, 'category', c.name, 'kind', c.kind,
                                          'planned', p.cents, 'actual', coalesce(a.cents, 0))
                       order by c.kind, c.position, c.name)
      from planned p
      join fin.categories c on c.id = p.category_id
      left join actual a on a.category_id = p.category_id), '[]'::jsonb),
    'outside_income', coalesce((
      select sum(a.cents) from actual a join fin.categories c on c.id = a.category_id
      where c.kind = 'income'
        and not exists (select 1 from planned p where p.category_id = a.category_id)), 0)
      + (select income from late),
    'outside_expense', coalesce((
      select sum(a.cents) from actual a join fin.categories c on c.id = a.category_id
      where c.kind in ('expense', 'partner_out') and coalesce(c.dre_line, '') <> 'fora'
        and not exists (select 1 from planned p where p.category_id = a.category_id)), 0)
      + (select expense from late))
$$;
