-- Where a POP applied to a case counts its working days (parity TR-032; ONE's case_pop_place): the lawsuit given, else
-- the case's latest lawsuit (the filed one first), its court's place (the kind, the system the court's table gives it,
-- the comarca) and that court's calendar over the days the steps may fall on (a year around the event). A case with no
-- lawsuit, and a POP of the team, have no place and an empty calendar: only weekends and national holidays (the rule).
-- The shape of @onejur/rules/deadlines' DeadlinePlace and CourtCalendar.
create or replace function private.pop_place(p_case uuid, p_lawsuit uuid, p_from date, p_to date) returns jsonb
language sql stable security definer set search_path = ''
as $$
  with l as (
    select x.* from lawsuits.lawsuits x
    where (p_lawsuit is not null and x.id = p_lawsuit)
       or (p_lawsuit is null and p_case is not null and x.case_id = p_case)
    order by (x.id = p_lawsuit) desc nulls last, (x.status = 'filed') desc, x.filed_on desc nulls last, x.created_at desc
    limit 1
  )
  select jsonb_build_object(
    'place', coalesce((select jsonb_build_object(
        'proceedingKind', l.kind,
        'system', coalesce(l.system, private.court_system_on(l.court, l.kind, l.comarca, l.filed_on)),
        'comarca', l.comarca) from l),
      jsonb_build_object('proceedingKind', null, 'system', null, 'comarca', null)),
    'calendar', jsonb_build_object(
      'years', coalesce((select jsonb_agg(jsonb_build_object('year', y.year, 'allComarcas', y.all_comarcas,
                                                             'comarcas', to_jsonb(y.comarcas), 'checkedOn', y.checked_on)
                                          order by y.year)
                         from ref.calendar_years y, l
                         where y.court = l.court and y.checked_on is not null
                           and y.year between extract(year from p_from)::int - 1 and extract(year from p_to)::int + 1),
                        '[]'::jsonb),
      'days', coalesce((select jsonb_agg(jsonb_build_object('day', k.day, 'kind', k.kind, 'label', k.label,
                                                            'proceedingKinds', to_jsonb(k.proceeding_kinds),
                                                            'systems', to_jsonb(k.systems), 'comarcas', to_jsonb(k.comarcas))
                                         order by k.day)
                        from ref.calendar_days k, l
                        where k.court = l.court and k.day between p_from - 400 and p_to + 400), '[]'::jsonb)))
$$;
