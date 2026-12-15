-- How many entries each view of the list holds (FI-008), with the same search: the counts beside the views, from the
-- same rows as the list.
drop function if exists api.fin_entry_counts(text);
create or replace function api.fin_entry_counts(p_query text)
returns table (
  todos bigint, receitas bigint, despesas bigint, cliente bigint, separar bigint, socios bigint, transferencias bigint,
  automaticos bigint, cancelados bigint
)
language sql stable security definer set search_path = ''
as $$
  with q as (
    select nullif(btrim(coalesce(p_query, '')), '') as text,
           nullif(regexp_replace(coalesce(p_query, ''), '[^0-9]', '', 'g'), '') as digits
  ),
  rows as (
    select e.*, a.kind as account_kind
    from fin.entries e
    join fin.accounts a on a.id = e.account_id
    left join fin.categories c on c.id = e.category_id
    left join cases.cases k on k.id = e.case_id
    cross join q
    where e.org_id = private.firm() and private.aal_ok() and private.finance_reads()
      and (q.text is null
           or e.counterparty ilike '%' || q.text || '%'
           or e.description ilike '%' || q.text || '%'
           or c.name ilike '%' || q.text || '%'
           or (q.digits is not null and k.number::text = q.digits))
  )
  select
    count(*) filter (where cancelled_at is null),
    count(*) filter (where cancelled_at is null and kind = 'income'),
    count(*) filter (where cancelled_at is null and kind = 'expense'),
    count(*) filter (where cancelled_at is null and kind = 'client_money'),
    count(*) filter (where cancelled_at is null and kind = 'client_money' and cents > 0 and apart_at is null
                       and account_kind <> 'custody'),
    count(*) filter (where cancelled_at is null and kind = 'partner'),
    count(*) filter (where cancelled_at is null and kind = 'transfer'),
    count(*) filter (where cancelled_at is null and by_one),
    count(*) filter (where cancelled_at is not null)
  from rows
$$;
