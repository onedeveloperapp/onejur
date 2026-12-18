-- The courts' console of the operator (parity TB-108, TB-109, TB-015a): each state court with its calendar years
-- checked and its systems; the calendars owed (TB-A05); the court screens OneJur files on, with the ways each allows
-- and the rule read; the paths OneJur learned; the DJEN's watch (the last look at each court, the looks of a day, a
-- court whose links point to another system than the one configured); the health of the firms' DJEN capture and of
-- the course readings, in counts only, never a firm's content.
create or replace function admin.courts_console() returns jsonb
language plpgsql stable security definer set search_path = ''
as $$
declare
  v_late int := coalesce(((select private.knobs()) ->> 'djen_late_hours')::int, 24);
begin
  if not private.operator_ok() then
    raise exception 'not_operator' using errcode = '42501';
  end if;
  return jsonb_build_object(
    'courts', coalesce((
      select jsonb_agg(jsonb_build_object(
        'court', c.acronym, 'uf', c.uf,
        'years', coalesce((select jsonb_agg(jsonb_build_object('year', y.year, 'checked_on', y.checked_on,
                                                               'days', (select count(*) from ref.calendar_days d
                                                                        where d.court = y.court
                                                                          and extract(year from d.day) = y.year))
                                            order by y.year)
                           from ref.calendar_years y where y.court = c.acronym), '[]'::jsonb),
        'systems', coalesce((select jsonb_agg(jsonb_build_object('kind', s.kind, 'system', s.system,
                                                                 'confirmed', s.confirmed) order by s.kind)
                             from ref.court_systems s where s.court = c.acronym), '[]'::jsonb),
        'probe', (select jsonb_build_object('at', p.at, 'ok', p.ok, 'ms', p.ms, 'items', p.items,
                                            'without_text', p.without_text, 'systems', p.systems, 'failure', p.failure)
                  from ops.djen_probes p where p.court = c.acronym order by p.at desc limit 1),
        -- A court whose links of a kind point mostly to another system than the one configured: seen before any act.
        'signals', coalesce((
          select jsonb_agg(jsonb_build_object('kind', k.key, 'seen', top.system, 'configured', s.system))
          from (select p.systems from ops.djen_probes p where p.court = c.acronym and p.ok order by p.at desc limit 1) lp
          cross join lateral jsonb_each(lp.systems) k
          cross join lateral (select e.key as system from jsonb_each_text(k.value) e
                              order by e.value::int desc limit 1) top
          join ref.court_systems s on s.court = c.acronym and s.kind = k.key
          where top.system <> s.system), '[]'::jsonb))
        order by c.acronym)
      from ref.courts c where c.acronym ~ '^TJ[A-Z]{2,3}$'), '[]'::jsonb),
    -- The calendars owed: a court with lawsuits in course and a year nobody checked (TB-A05), counts only.
    'owed', coalesce((select jsonb_agg(jsonb_build_object('court', o.court, 'year', o.year, 'lawsuits', o.lawsuits)
                                       order by o.court, o.year)
                      from private.calendars_owed() o), '[]'::jsonb),
    'screens', coalesce((
      select jsonb_agg(jsonb_build_object('key', s.key, 'court', s.court, 'system', s.system, 'name', s.name,
                                          'host', s.host, 'login_kind', s.login_kind, 'ways', to_jsonb(s.ways),
                                          'asks_contact', s.asks_contact, 'rule_note', s.rule_note,
                                          'rule_read_on', s.rule_read_on, 'found_at', s.found_at,
                                          'maps', coalesce((select jsonb_agg(jsonb_build_object(
                                              'id', m.id, 'version', m.version, 'status', m.status,
                                              'steps', jsonb_array_length(m.steps), 'learned_at', m.learned_at,
                                              'trusted_at', m.trusted_at) order by m.version desc)
                                            from ref.screen_maps m where m.system_key = s.key), '[]'::jsonb))
                       order by (s.found_at is null), s.key)
      from ref.screen_systems s), '[]'::jsonb),
    'channels', coalesce((
      select jsonb_agg(jsonb_build_object('court', m.court, 'system', m.system, 'endpoint', m.endpoint,
                                          'homologation_endpoint', m.homologation_endpoint, 'version', m.version,
                                          'enabled', m.enabled, 'confirmed', m.confirmed, 'fixed_ip', m.fixed_ip,
                                          'codes', m.codes, 'note', m.note, 'updated_at', m.updated_at,
                                          'firms', (select count(*) from core.connections c
                                                    where c.provider = 'mni.' || lower(m.court) and c.owner_id is null
                                                      and c.status in ('connected', 'error')))
                       order by m.court, m.system)
      from ref.machine_channels m where m.channel = 'mni'), '[]'::jsonb),
    'watch', jsonb_build_object(
      'looks_day', (select count(*) from ops.djen_probes p where p.at > now() - interval '1 day'),
      'failed_day', (select count(*) from ops.djen_probes p where p.at > now() - interval '1 day' and not p.ok),
      'down', exists (select 1 from ops.attention a where a.kind = 'lawsuits.djen_down')),
    'capture', jsonb_build_object(
      'registrations', (select count(*) from lawsuits.djen_reads),
      'never_read', (select count(*) from lawsuits.djen_reads r where r.last_at is null),
      'late', (select count(*) from lawsuits.djen_reads r
               where r.last_at is not null and r.last_at < now() - make_interval(hours => v_late)),
      'failing', coalesce((select jsonb_object_agg(x.code, x.n) from (
                             select r.last_code as code, count(*) as n from lawsuits.djen_reads r
                             where r.failed_at is not null and r.last_code is not null group by r.last_code) x),
                          '{}'::jsonb),
      'oldest', (select min(r.last_at) from lawsuits.djen_reads r),
      'publications_day', (select count(*) from lawsuits.publications p where p.captured_at > now() - interval '1 day')),
    'course', jsonb_build_object(
      'lawsuits', (select count(*) from lawsuits.course_reads),
      'read_week', (select count(*) from lawsuits.course_reads r where r.last_ok_at > now() - interval '7 days'),
      'failing', (select count(*) from lawsuits.course_reads r where r.failures > 0 and r.failure <> 'no_source'),
      'no_source', (select count(*) from lawsuits.course_reads r where r.failure = 'no_source')));
end
$$;
