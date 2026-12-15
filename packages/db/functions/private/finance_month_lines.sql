-- The sums of a month of a firm's books, for the management report (FI-067, FI-068, FI-071), computed on reading on
-- purpose (the reports are rare): by competence, each line of the income statement by category (the revenue, the
-- deductions, the costs, the expenses with the pro-labore, the financial result), what a bill's payment paid above it
-- taken out of the bill's category and said on the financial line (the fines and the interest, each apart where known,
-- the rest as not split), the receivables written off in the month on a line of their own, the distribution of profits
-- below the result, and whether any tax was entered; by the day of the cash, the cash flow by the direct method with the
-- client's money in a block of its own and the transfers left out; by competence, the income and the expenses of each
-- cost center; and by the day of the cash, the partners' categories (socio.*) by who was written. A client's money, the
-- transfers and the partners' capital never reach the income statement (Código Civil, art. 668). Only what was entered
-- appears; nothing here is a tax nor the accounting. Internal: api.fin_report reads it for three months.
create or replace function private.finance_month_lines(p_org uuid, p_month date) returns jsonb
language sql stable security definer set search_path = ''
as $$
  with m as (
    select date_trunc('month', p_month)::date as first,
           (date_trunc('month', p_month) + interval '1 month - 1 day')::date as last
  ),
  paid as (
    select p.entry_id, sum(p.extra_cents)::bigint as extra, sum(p.fine_cents)::bigint as fine,
           sum(p.interest_cents)::bigint as interest
    from fin.bill_payments p
    where p.org_id = p_org and p.undone_at is null
    group by p.entry_id
  ),
  live as (
    select e.kind, e.cents, e.occurred_on, e.competence_on, e.counterparty, e.cost_center_id,
           c.code, c.name as category, c.dre_line, c.dfc_line,
           coalesce(p.extra, 0) as late_extra, coalesce(p.fine, 0) as late_fine, coalesce(p.interest, 0) as late_interest
    from fin.entries e
    left join fin.categories c on c.id = e.category_id
    left join paid p on p.entry_id = e.id
    where e.org_id = p_org and e.cancelled_at is null
  ),
  dre_rows as (
    select coalesce(l.dre_line, case when l.kind = 'income' then 'receita' else 'despesa' end) as line,
           coalesce(l.category, 'Sem categoria') as category,
           l.cents - sign(l.cents)::bigint * least(l.late_extra, abs(l.cents)) as cents
    from live l cross join m
    where l.competence_on between m.first and m.last and l.kind in ('income', 'expense', 'partner')
      and coalesce(l.dre_line, '') <> 'fora'
    union all
    select 'financeiro', x.category, x.cents
    from live l
    cross join m
    cross join lateral (values
      (case when l.cents > 0 then 'Multas recebidas' else 'Multas pagas' end, sign(l.cents)::bigint * l.late_fine),
      (case when l.cents > 0 then 'Juros recebidos' else 'Juros pagos' end, sign(l.cents)::bigint * l.late_interest),
      (case when l.cents > 0 then 'Juros e multas recebidos, sem separar' else 'Juros e multas pagos, sem separar' end,
       sign(l.cents)::bigint * (l.late_extra - l.late_fine - l.late_interest))
    ) as x (category, cents)
    where l.competence_on between m.first and m.last and l.kind in ('income', 'expense', 'partner')
      and coalesce(l.dre_line, '') <> 'fora' and l.late_extra > 0 and x.cents <> 0
  )
  select jsonb_build_object(
    'dre', coalesce((
      select jsonb_agg(jsonb_build_object('line', x.line, 'category', x.category, 'cents', x.cents)
                       order by x.line, x.category)
      from (select r.line, r.category, sum(r.cents)::bigint as cents from dre_rows r group by 1, 2) x
      where x.cents <> 0), '[]'::jsonb),
    'distribution', coalesce((
      select sum(-l.cents)::bigint from live l cross join m
      where l.competence_on between m.first and m.last and l.code = 'socio.lucros'), 0),
    'losses', coalesce((
      select sum(b.cents - b.paid_cents)::bigint from fin.bills b cross join m
      where b.org_id = p_org and b.status = 'written_off' and b.direction = 'receive'
        and (b.closed_at at time zone 'America/Sao_Paulo')::date between m.first and m.last), 0),
    'taxes', exists (
      select 1 from live l cross join m
      where l.competence_on between m.first and m.last and l.code = 'despesa.tributos'),
    'dfc', coalesce((
      select jsonb_agg(jsonb_build_object('line', x.line, 'cents', x.cents) order by x.line)
      from (
        select case when l.kind = 'client_money' then 'clientes' else coalesce(nullif(l.dfc_line, 'fora'), 'operacional') end
                 as line,
               sum(l.cents)::bigint as cents
        from live l cross join m
        where l.occurred_on between m.first and m.last and l.kind <> 'transfer'
        group by 1
      ) x), '[]'::jsonb),
    'centers', coalesce((
      select jsonb_agg(jsonb_build_object('center', x.center, 'income', x.income, 'expense', x.expense)
                       order by x.center nulls last)
      from (
        select cc.name as center,
               coalesce(sum(l.cents) filter (where l.cents > 0), 0)::bigint as income,
               coalesce(-sum(l.cents) filter (where l.cents < 0), 0)::bigint as expense
        from live l
        cross join m
        left join fin.cost_centers cc on cc.id = l.cost_center_id
        where l.competence_on between m.first and m.last and l.kind in ('income', 'expense')
          and coalesce(l.dre_line, '') <> 'fora'
        group by cc.name
      ) x), '[]'::jsonb),
    'partners', coalesce((
      select jsonb_agg(jsonb_build_object('partner', x.partner, 'category', x.category, 'cents', x.cents)
                       order by x.partner, x.category)
      from (
        select coalesce(nullif(btrim(l.counterparty), ''), 'Sem nome') as partner, l.category,
               sum(l.cents)::bigint as cents
        from live l cross join m
        where l.occurred_on between m.first and m.last and l.code like 'socio.%'
        group by 1, 2
      ) x), '[]'::jsonb))
$$;
