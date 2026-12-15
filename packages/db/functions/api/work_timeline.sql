-- What OneJur did in a period, for the Hoje (parity TR-005): the acts of the ledger that stayed, newest first, equal
-- acts in a row as one line with how many, at most eight lines; and the month's total as the page "Trabalho do OneJur"
-- counts it (the same summary, so the two never differ). Only the core's kinds (a module's stay in the module), and
-- the books' only to who reads the books (FI-080).
create or replace function api.work_timeline(p_from timestamptz) returns jsonb
language sql stable security definer set search_path = ''
as $$
  with firm as (select private.firm() as id),
  acts as (
    select l.kind, l.at, l.case_id,
           row_number() over (order by l.at desc, l.id desc)
             - row_number() over (partition by l.kind order by l.at desc, l.id desc) as island
    from ops.work_ledger l
    join ref.work_kinds k on k.kind = l.kind and k.counts and k.family is not null
      and (k.family <> 'financeiro' or private.finance_reads())
    where l.org_id = (select id from firm) and l.at >= greatest(p_from, now() - interval '31 days')
      and l.undone_at is null and l.module_key is null
    order by l.at desc
    limit 400
  ),
  lines as (
    select a.kind, count(*)::int as count, max(a.at) as last_at, min(a.at) as first_at,
           case when count(distinct a.case_id) = 1 then max(a.case_id::text)::uuid end as case_id
    from acts a group by a.kind, a.island
  )
  select case when (select id from firm) is null then null else jsonb_build_object(
    'lines', coalesce((select jsonb_agg(jsonb_build_object('kind', x.kind, 'count', x.count, 'last_at', x.last_at,
                                                           'first_at', x.first_at, 'case_id', x.case_id)
                                        order by x.last_at desc)
                       from (select * from lines order by last_at desc limit 8) x), '[]'::jsonb),
    'acts', (select count(*)::int from acts),
    'month_total', coalesce((select sum(w.acts + w.assisted)::int from ops.work_months w
                             join ref.work_kinds k on k.kind = w.kind
                             where w.org_id = (select id from firm)
                               and (k.family is distinct from 'financeiro' or private.finance_reads())
                               and w.month = date_trunc('month', private.brasilia_today()::timestamp)::date), 0)
  ) end
$$;
