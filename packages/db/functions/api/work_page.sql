-- What OneJur did for the firm in each of the last 12 months of Brasília (parity TR-049, TR-050): every kind of work
-- with its family and the decision it follows, what OneJur did alone and stayed, what a person approved and the test
-- firm's acts, each month apart; the minutes each act would take a person (the firm's estimate, else OneJur's); and, to
-- who decides for the firm alone, the average cost of an hour. Never a person's measure. The books' family only to who
-- reads the books (FI-080). `since` is the month of Brasília the firm came in, before which nothing is counted, so the
-- page draws no month it could not have. Null outside a firm.
create or replace function api.work_page() returns jsonb
language sql stable security definer set search_path = ''
as $$
  with firm as (select private.firm() as id),
  months as (
    select (date_trunc('month', private.brasilia_today()::timestamp) - make_interval(months => n))::date as month
    from generate_series(11, 0, -1) n
  )
  select case when (select id from firm) is null then null else jsonb_build_object(
    'months', (select jsonb_agg(m.month order by m.month) from months m),
    'since', (select date_trunc('month', (f.created_at at time zone 'America/Sao_Paulo'))::date
              from core.firms f where f.id = (select id from firm)),
    'decides', private.decides(),
    'cost_cents', case when private.decides() then (select c.hour_cents from core.firm_work_cost c
                                                    where c.org_id = (select id from firm)) end,
    'kinds', coalesce((
      select jsonb_agg(jsonb_build_object(
          'kind', k.kind, 'family', k.family, 'position', k.position, 'decision', k.decision,
          'default_minutes', k.minutes,
          'firm_minutes', (select f.minutes from core.firm_work_minutes f
                           where f.org_id = (select id from firm) and f.kind = k.kind),
          'acts', (select jsonb_agg(coalesce(w.acts, 0) order by m.month) from months m
                   left join ops.work_months w on w.org_id = (select id from firm) and w.month = m.month
                     and w.kind = k.kind),
          'assisted', (select jsonb_agg(coalesce(w.assisted, 0) order by m.month) from months m
                       left join ops.work_months w on w.org_id = (select id from firm) and w.month = m.month
                         and w.kind = k.kind),
          'tests', (select jsonb_agg(coalesce(w.tests, 0) order by m.month) from months m
                    left join ops.work_months w on w.org_id = (select id from firm) and w.month = m.month
                      and w.kind = k.kind))
        order by k.position, k.kind)
      from ref.work_kinds k where k.family is not null and k.counts
        -- The books' acts only to who reads the books (FI-080).
        and (k.family <> 'financeiro' or private.finance_reads())), '[]'::jsonb)
  ) end
$$;
