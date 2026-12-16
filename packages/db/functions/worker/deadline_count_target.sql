-- What the count of a deadline reads (parity TB-036, TB-039, TB-041): the term, where its lawsuit runs (the court, its
-- justice, the comarca, the kind and the system the court's table gives it), the court's calendar of the years the
-- term may cross (the year it starts and the two after; a year checked against the court's act, never one only its law
-- forecasts, so the count says it supposed), and the firm's internal days for its act (2 business days
-- unless the firm said otherwise; 0 turns it off: TR-046, TB-041). Null for a deadline gone or cancelled, and for one
-- of the previous system, which has no term to count (TB-044).
create or replace function worker.deadline_count_target(p_deadline uuid) returns jsonb
language sql stable security definer set search_path = ''
as $$
  select jsonb_build_object(
    'org_id', d.org_id, 'status', d.status, 'days', d.days, 'counting', d.counting, 'trigger', d.trigger,
    'start_on', d.start_on, 'portal_on', d.portal_on, 'act', d.act, 'confirmed_on', d.confirmed_on,
    'court', l.court, 'justice', c.justice, 'comarca', l.comarca, 'kind', l.kind,
    'system', coalesce(l.system, private.court_system_on(l.court, l.kind, l.comarca, l.filed_on)),
    'internal_days', coalesce((select i.days from lawsuits.internal_days i where i.org_id = d.org_id and i.act = d.act),
                              (select i.days from lawsuits.internal_days i where i.org_id = d.org_id and i.act = '*'), 2),
    'years', coalesce((select jsonb_agg(jsonb_build_object('year', y.year, 'allComarcas', y.all_comarcas,
                                                           'comarcas', to_jsonb(y.comarcas), 'checkedOn', y.checked_on))
                       from ref.calendar_years y
                       where y.court = l.court and y.checked_on is not null
                         and y.year between extract(year from d.start_on)::int
                                        and extract(year from d.start_on)::int + 2), '[]'::jsonb),
    'calendar_days', coalesce((select jsonb_agg(jsonb_build_object('day', k.day, 'kind', k.kind, 'label', k.label,
                                                  'proceedingKinds', to_jsonb(k.proceeding_kinds),
                                                  'systems', to_jsonb(k.systems), 'comarcas', to_jsonb(k.comarcas))
                                                order by k.day)
                               from ref.calendar_days k
                               where k.court = l.court and k.day between d.start_on - 7 and d.start_on + 800),
                              '[]'::jsonb))
  from lawsuits.deadlines d
  join lawsuits.lawsuits l on l.id = d.lawsuit_id and l.org_id = d.org_id
  left join ref.courts c on c.acronym = l.court
  where d.id = p_deadline and d.status <> 'cancelled' and d.trigger <> 'previous_system'
$$;
