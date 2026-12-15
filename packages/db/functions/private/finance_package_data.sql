-- What the accountant's package of a month carries (FI-074, FI-075), read for the download in the person's browser and
-- for the e-mail the worker writes, so both write the very same workbook: the month's sums (private.finance_month_lines),
-- the fees received in the month with the invoice the firm recorded for each, and the month's movement by the day of
-- the cash (day, account, kind, category, cost center, value, the case's number, whether OneJur wrote it). Never who a
-- movement was of nor its words: no client's name leaves the firm; a case goes by its number. Internal.
create or replace function private.finance_package_data(p_org uuid, p_month date) returns jsonb
language sql stable security definer set search_path = ''
as $$
  with m as (
    select date_trunc('month', p_month)::date as first,
           (date_trunc('month', p_month) + interval '1 month - 1 day')::date as last
  )
  select jsonb_build_object(
    'month', (select first from m),
    'lines', private.finance_month_lines(p_org, (select first from m)),
    'invoices', coalesce((
      select jsonb_agg(jsonb_build_object(
          'entry_id', e.id, 'cents', e.cents, 'competence', e.competence_on, 'occurred_on', e.occurred_on,
          'case_number', k.number, 'invoice', i.number, 'issued_on', i.issued_on)
        order by e.occurred_on, e.id)
      from fin.entries e
      join fin.categories c on c.id = e.category_id
      cross join m
      left join cases.cases k on k.id = e.case_id
      left join fin.invoices i on i.entry_id = e.id
      where e.org_id = p_org and e.cancelled_at is null and e.kind = 'income'
        and c.code in ('receita.contratuais', 'receita.exito', 'receita.sucumbencia')
        and e.occurred_on between m.first and m.last), '[]'::jsonb),
    'movement', coalesce((
      select jsonb_agg(jsonb_build_object(
          'day', e.occurred_on, 'account', a.name, 'kind', e.kind, 'category', c.name, 'center', x.name,
          'cents', e.cents, 'case_number', k.number, 'by_one', e.by_one)
        order by e.occurred_on, e.created_at, e.id)
      from fin.entries e
      join fin.accounts a on a.id = e.account_id
      cross join m
      left join fin.categories c on c.id = e.category_id
      left join fin.cost_centers x on x.id = e.cost_center_id
      left join cases.cases k on k.id = e.case_id
      where e.org_id = p_org and e.cancelled_at is null and e.occurred_on between m.first and m.last), '[]'::jsonb))
$$;
