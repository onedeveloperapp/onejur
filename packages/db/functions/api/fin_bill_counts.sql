-- How many bills each view of the list holds (FI-029), under the same search: the counts beside the views, from the
-- same rows as the list.
drop function if exists api.fin_bill_counts(text);
create or replace function api.fin_bill_counts(p_query text)
returns table (pagar bigint, receber bigint, vencidas bigint, cobrar bigint, pagas bigint, fechadas bigint)
language sql stable security definer set search_path = ''
as $$
  with q as (
    select nullif(btrim(coalesce(p_query, '')), '') as text,
           nullif(regexp_replace(coalesce(p_query, ''), '[^0-9]', '', 'g'), '') as digits,
           private.brasilia_today() as today
  ),
  rows as (
    select b.status, b.direction, b.due_on < q.today as late
    from fin.bills b
    left join fin.categories c on c.id = b.category_id
    left join cases.cases k on k.id = b.case_id
    cross join q
    where b.org_id = private.firm() and private.aal_ok() and private.finance_reads()
      and (q.text is null
           or b.counterparty ilike '%' || q.text || '%'
           or b.description ilike '%' || q.text || '%'
           or c.name ilike '%' || q.text || '%'
           or (q.digits is not null and k.number::text = q.digits))
  )
  select
    count(*) filter (where status = 'open' and direction = 'pay'),
    count(*) filter (where status = 'open' and direction = 'receive'),
    count(*) filter (where status = 'open' and direction = 'pay' and late),
    count(*) filter (where status = 'open' and direction = 'receive' and late),
    count(*) filter (where status = 'paid'),
    count(*) filter (where status in ('cancelled', 'renegotiated', 'written_off'))
  from rows
$$;
