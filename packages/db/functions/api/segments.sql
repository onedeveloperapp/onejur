-- The Segments page for a person of the firm (parity MK-029, MK-030; a support visit only reads): what the person may
-- do (make segments: who decides for the firm or the controladoria; accept the term: who decides); the marketing term
-- in force and whether the firm accepted it; the numbers, in every area, by the rule of the segments: the people a
-- segment may take, those who said no to the firm's marketing, and the minors, always left out; the firm's areas, its
-- own by name and then a module's; the kinds of case of each own area's script; the cities, states and professions
-- the people a segment may take have, the most common first, each with how many; and, for who makes segments, the
-- segments, those in use first and by name, each with how many people it holds now while the term is accepted. Null
-- for whoever is not of the firm.
create or replace function api.segments() returns jsonb
language plpgsql stable security definer set search_path = ''
as $$
declare
  firm uuid := private.funnel_reader();
  manages boolean := private.segment_manager() is not null;
  term jsonb;
begin
  if firm is null then
    return null;
  end if;
  term := private.marketing_term(firm);
  return jsonb_build_object(
    'may', jsonb_build_object(
      'manage', manages,
      'accept', private.decides() and current_setting('app.visit', true) is distinct from 'on'),
    'term', term,
    'numbers', (select jsonb_build_object(
                  'reachable', count(*) filter (where not b.minor and not b.refused),
                  'refused', count(*) filter (where b.refused and not b.minor),
                  'minors', count(*) filter (where b.minor))
                from private.segment_base(firm, null) b),
    'areas', coalesce((select jsonb_agg(jsonb_build_object('id', a.id, 'name', a.name, 'own', l.module_key is null,
                                                           'types', case when l.module_key is null
                                                             then private.gestao_area_types(a.id) else '[]'::jsonb end)
                                        order by l.module_key is not null, lower(a.name), a.id)
                       from core.firm_areas a left join ref.law_areas l on l.key = a.law_area
                       where a.org_id = firm and a.removed_at is null), '[]'::jsonb),
    'options', (
      with reach as (
        select p.city, p.uf, p.profession
        from private.segment_base(firm, null) b join core.people p on p.id = b.person_id
        where not b.minor and not b.refused
      )
      select jsonb_build_object(
        'cities', coalesce((select jsonb_agg(jsonb_build_object('value', v.label, 'count', v.n)
                                             order by v.n desc, v.label)
                            from (select mode() within group (order by btrim(r.city)) as label, count(*)::int as n
                                  from reach r where nullif(btrim(r.city), '') is not null
                                  group by private.plain_words(r.city)
                                  order by count(*) desc, 1 limit 300) v), '[]'::jsonb),
        'ufs', coalesce((select jsonb_agg(jsonb_build_object('value', v.label, 'count', v.n)
                                          order by v.n desc, v.label)
                         from (select upper(r.uf) as label, count(*)::int as n from reach r
                               where r.uf is not null group by upper(r.uf)) v), '[]'::jsonb),
        'professions', coalesce((select jsonb_agg(jsonb_build_object('value', v.label, 'count', v.n)
                                                  order by v.n desc, v.label)
                                 from (select mode() within group (order by btrim(r.profession)) as label,
                                              count(*)::int as n
                                       from reach r where nullif(btrim(r.profession), '') is not null
                                       group by private.plain_words(r.profession)
                                       order by count(*) desc, 1 limit 300) v), '[]'::jsonb))),
    'segments', case when manages then coalesce((
      select jsonb_agg(jsonb_build_object(
               'id', s.id, 'name', s.name, 'filters', s.filters,
               'count', case when (term ->> 'accepted')::boolean and s.archived_at is null
                          and private.segment_filters_ok(firm, s.filters)
                          then (select count(*) from private.segment_people(firm, s.filters)) end,
               'fits', private.segment_filters_ok(firm, s.filters),
               'by', coalesce(u.display_name, c.display_name), 'at', s.updated_at,
               'archivedAt', s.archived_at, 'archivedReason', s.archived_reason)
             order by s.archived_at is not null, lower(s.name), s.id)
      from mkt.segments s
      left join core.profiles c on c.id = s.created_by
      left join core.profiles u on u.id = s.updated_by
      where s.org_id = firm), '[]'::jsonb) end);
end
$$;
