-- What the limit of a session reads (parity TB-057; sustentacao-v2): the session, the court's rule for its body and
-- kind (the court's body 'tribunal' when it has no rule of the body), where the lawsuit runs and the court's calendar
-- of the weeks before it. Null for a session gone or withdrawn.
create or replace function worker.session_limit_target(p_session uuid) returns jsonb
language sql stable security definer set search_path = ''
as $$
  select jsonb_build_object(
    'session_on', s.session_on, 'session_hour', s.session_hour, 'pauta_on', s.pauta_on,
    'comarca', l.comarca, 'kind', l.kind,
    'system', coalesce(l.system, private.court_system_on(l.court, l.kind, l.comarca, l.filed_on)),
    'rule', (select to_jsonb(r) from ref.oral_argument_rules r
             where r.court = l.court and r.session_kind = s.session_kind and r.body in (s.body, 'tribunal')
             order by (r.body = s.body) desc limit 1),
    'years', coalesce((select jsonb_agg(jsonb_build_object('year', y.year, 'allComarcas', y.all_comarcas,
                                                           'comarcas', to_jsonb(y.comarcas), 'checkedOn', y.checked_on))
                       from ref.calendar_years y
                       where y.court = l.court and y.checked_on is not null
                         and y.year between extract(year from s.session_on)::int - 1
                                        and extract(year from s.session_on)::int), '[]'::jsonb),
    'calendar_days', coalesce((select jsonb_agg(jsonb_build_object('day', k.day, 'kind', k.kind, 'label', k.label,
                                                  'proceedingKinds', to_jsonb(k.proceeding_kinds),
                                                  'systems', to_jsonb(k.systems), 'comarcas', to_jsonb(k.comarcas))
                                                order by k.day)
                               from ref.calendar_days k
                               where k.court = l.court and k.day between least(s.session_on, coalesce(s.pauta_on, s.session_on)) - 60
                                                                     and s.session_on + 60), '[]'::jsonb))
  from lawsuits.judgment_sessions s
  join lawsuits.lawsuits l on l.id = s.lawsuit_id
  where s.id = p_session and s.status = 'scheduled'
$$;
