-- A firm's week in numbers (parity TR-080), from the Monday named to the Sunday after it in Brasília's days, beside the
-- week before; what the next week holds; what waits now; and what OneJur did in the month the week ends in, as
-- ops.work_months keeps it (the firm's own minutes where it set them). Counts and one sum of money of the alvarás
-- received; never a client, a lawsuit's number or a person. The test cases count only while the firm has no real case
-- (TR-055), and the answer says so. Whether there is anything to say is the worker's rule to decide.
create or replace function private.gestao_week_facts(p_org uuid, p_week date) returns jsonb
language sql stable security definer set search_path = ''
as $$
  with w as (
    select p_week - (extract(isodow from p_week)::int - 1) as monday
  ),
  b as (
    select w.monday,
           private.brasilia_start(w.monday) as from_at,
           private.brasilia_start(w.monday + 7) as to_at,
           private.brasilia_start(w.monday - 7) as before_at,
           date_trunc('month', (w.monday + 6)::timestamp)::date as month,
           not private.gestao_has_real_case(p_org) as tests
    from w
  ),
  k as (
    select c.id, c.opened_at, c.origin, c.stage, c.stage_since,
           (select min(l.created_at) from lawsuits.lawsuits l where l.case_id = c.id and l.origin = 'filing') as filed_at
    from cases.cases c cross join b
    where c.org_id = p_org and (b.tests or not c.is_test)
  ),
  f as (
    select x.kind, x.result, x.received_on, x.received_cents,
           coalesce(p.available_on, (x.created_at at time zone 'America/Sao_Paulo')::date) as day
    from lawsuits.facts x
    join cases.cases c on c.id = x.case_id
    left join lawsuits.publications p on p.id = x.publication_id
    cross join b
    where x.org_id = p_org and x.status <> 'corrected' and (b.tests or not c.is_test)
  )
  select jsonb_build_object(
    'week', b.monday::text,
    'week_end', (b.monday + 6)::text,
    'tests_counted', b.tests,
    'cases', jsonb_build_object(
      'opened', (select count(*) from k where k.origin <> 'import' and k.opened_at >= b.from_at and k.opened_at < b.to_at),
      'opened_before', (select count(*) from k where k.origin <> 'import' and k.opened_at >= b.before_at
                          and k.opened_at < b.from_at),
      'closings', (select count(*) from cases.closings cl join k on k.id = cl.case_id
                   where cl.closed_on >= b.monday and cl.closed_on < b.monday + 7),
      'closings_before', (select count(*) from cases.closings cl join k on k.id = cl.case_id
                          where cl.closed_on >= b.monday - 7 and cl.closed_on < b.monday),
      'filed', (select count(*) from k where k.filed_at >= b.from_at and k.filed_at < b.to_at),
      'filed_before', (select count(*) from k where k.filed_at >= b.before_at and k.filed_at < b.from_at),
      'ended', (select count(*) from k where k.stage in ('closed', 'refused') and k.stage_since >= b.from_at
                  and k.stage_since < b.to_at and (k.origin <> 'import' or k.stage_since > k.opened_at + interval '1 minute')),
      'ended_before', (select count(*) from k where k.stage in ('closed', 'refused') and k.stage_since >= b.before_at
                         and k.stage_since < b.from_at
                         and (k.origin <> 'import' or k.stage_since > k.opened_at + interval '1 minute')),
      'going', (select count(*) from k where k.stage not in ('closed', 'refused'))),
    'outcomes', jsonb_build_object(
      'won', (select count(*) from f where f.kind = 'sentenca' and f.result = 'procedente'
                and f.day >= b.monday and f.day < b.monday + 7),
      'partial', (select count(*) from f where f.kind = 'sentenca' and f.result = 'parcial'
                    and f.day >= b.monday and f.day < b.monday + 7),
      'lost', (select count(*) from f where f.kind = 'sentenca' and f.result = 'improcedente'
                 and f.day >= b.monday and f.day < b.monday + 7),
      'settlements', (select count(*) from f where f.kind = 'acordo' and f.day >= b.monday and f.day < b.monday + 7),
      'final', (select count(*) from f where f.kind = 'transito' and f.day >= b.monday and f.day < b.monday + 7),
      'received', (select count(*) from f where f.kind = 'alvara' and f.received_on >= b.monday
                     and f.received_on < b.monday + 7),
      'received_cents', (select coalesce(sum(f.received_cents), 0) from f where f.kind = 'alvara'
                           and f.received_on >= b.monday and f.received_on < b.monday + 7)),
    'ahead', jsonb_build_object(
      'deadlines', (select count(*) from lawsuits.deadlines d join cases.cases c on c.id = d.case_id
                    where d.org_id = p_org and d.status in ('open', 'to_confirm') and (b.tests or not c.is_test)
                      and coalesce(d.confirmed_on, d.due_on) >= b.monday + 7
                      and coalesce(d.confirmed_on, d.due_on) < b.monday + 14),
      'hearings', (select count(*) from lawsuits.hearings h join cases.cases c on c.id = h.case_id
                   where h.org_id = p_org and h.status = 'scheduled' and (b.tests or not c.is_test)
                     and h.starts_at >= b.to_at and h.starts_at < private.brasilia_start(b.monday + 14))),
    'waiting', jsonb_build_object(
      'attention', (select count(*) from ops.attention a where a.org_id = p_org and a.shows_from <= now()),
      'overdue', (select count(*) from lawsuits.deadlines d join cases.cases c on c.id = d.case_id
                  where d.org_id = p_org and d.status in ('open', 'to_confirm') and (b.tests or not c.is_test)
                    and coalesce(d.confirmed_on, d.due_on) < private.brasilia_today()),
      'approvals', (select count(*) from ai.approvals a where a.org_id = p_org and a.status = 'pending')),
    'onejur', jsonb_build_object(
      'month', b.month::text,
      'acts', (select coalesce(sum(m.acts + case when b.tests then m.tests else 0 end), 0) from ops.work_months m
               where m.org_id = p_org and m.month = b.month),
      'minutes', (select coalesce(round(sum((m.acts + case when b.tests then m.tests else 0 end)
                                            * coalesce(fm.minutes, k.minutes))), 0)
                  from ops.work_months m
                  join ref.work_kinds k on k.kind = m.kind
                  left join core.firm_work_minutes fm on fm.org_id = m.org_id and fm.kind = m.kind
                  where m.org_id = p_org and m.month = b.month)))
  from b
$$;
