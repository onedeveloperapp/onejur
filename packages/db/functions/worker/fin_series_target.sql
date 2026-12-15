-- What the series of a firm's books need today (fin.series; FI-030; the rule serie-v1 runs in the worker): Brasília's
-- day, the setting, the movements of the last whole months that may make a series (an income or an expense not
-- cancelled, never the payment of a bill, with its bank memo when it came from a statement), what already takes a key
-- (the open bills' counterparties and every series kept, made or stopped), and the active series that owe their next
-- bill (none of them still open). Null with the books closed.
create or replace function worker.fin_series_target(p_org uuid) returns jsonb
language sql stable security definer set search_path = ''
as $$
  with k as (
    select private.brasilia_today() as today,
           coalesce((select private.knobs()) -> 'finance_bills', '{}'::jsonb) as knobs
  ),
  m as (
    select k.*, least(greatest(coalesce((k.knobs ->> 'series_months')::int, 3), 2), 12) as months
    from k
  )
  select jsonb_build_object(
    'today', m.today,
    'knobs', m.knobs,
    'moves', coalesce((
      select jsonb_agg(jsonb_build_object(
               'direction', case when e.cents < 0 then 'pay' else 'receive' end, 'counterparty', e.counterparty,
               'memo', l.memo, 'category_id', e.category_id, 'cents', abs(e.cents), 'occurred_on', e.occurred_on))
      from fin.entries e
      left join fin.statement_lines l on l.id = e.statement_line_id
      where e.org_id = p_org and e.cancelled_at is null and e.kind in ('income', 'expense')
        and e.occurred_on >= (date_trunc('month', m.today) - make_interval(months => m.months))::date
        and e.occurred_on < date_trunc('month', m.today)::date
        and not exists (select 1 from fin.bill_payments p where p.entry_id = e.id and p.undone_at is null)),
      '[]'::jsonb),
    'open_bills', coalesce((
      select jsonb_agg(jsonb_build_object('direction', b.direction, 'counterparty', b.counterparty))
      from fin.bills b where b.org_id = p_org and b.status = 'open' and b.counterparty is not null), '[]'::jsonb),
    'keys', coalesce((
      select jsonb_agg(s.direction || '|' || s.match_key) from fin.series s where s.org_id = p_org), '[]'::jsonb),
    'series', coalesce((
      select jsonb_agg(jsonb_build_object('id', s.id, 'day', s.day, 'last_due_on', s.last_due_on))
      from fin.series s
      where s.org_id = p_org and s.status = 'active'
        and not exists (select 1 from fin.bills b where b.series_id = s.id and b.status = 'open')), '[]'::jsonb))
  from m
  where exists (select 1 from fin.firm_settings s where s.org_id = p_org and s.opened_on is not null)
$$;
