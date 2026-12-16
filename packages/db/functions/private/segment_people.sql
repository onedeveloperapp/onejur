-- Who is in a segment now (parity MK-029): of the people its area may take (private.segment_facts), those its every
-- filter lets through; a filter left out, or an empty list, lets everyone through. A list matches when one of the
-- person's values is in it; the cities and the professions are compared as words (private.plain_words); an age
-- filter leaves out who has no birth date. Never stored: read each time.
create or replace function private.segment_people(p_firm uuid, p_filters jsonb) returns table (person_id uuid)
language sql stable security definer set search_path = ''
as $$
  with f as (
    select nullif(p_filters ->> 'area', '')::uuid as area,
           array(select jsonb_array_elements_text(coalesce(p_filters -> 'case_types', '[]'::jsonb))) as case_types,
           array(select jsonb_array_elements_text(coalesce(p_filters -> 'origins', '[]'::jsonb))) as origins,
           array(select jsonb_array_elements_text(coalesce(p_filters -> 'outcomes', '[]'::jsonb))) as outcomes,
           array(select private.plain_words(e)
                 from jsonb_array_elements_text(coalesce(p_filters -> 'cities', '[]'::jsonb)) e) as cities,
           array(select upper(e) from jsonb_array_elements_text(coalesce(p_filters -> 'ufs', '[]'::jsonb)) e) as ufs,
           array(select private.plain_words(e)
                 from jsonb_array_elements_text(coalesce(p_filters -> 'professions', '[]'::jsonb)) e) as professions,
           (p_filters ->> 'age_min')::int as age_min,
           (p_filters ->> 'age_max')::int as age_max,
           (p_filters ->> 'active')::boolean as active
  )
  select s.person_id
  from f
  cross join lateral private.segment_facts(p_firm, f.area) s
  join core.people p on p.id = s.person_id
  where (cardinality(f.case_types) = 0 or s.case_types && f.case_types)
    and (cardinality(f.origins) = 0 or s.channels && f.origins)
    and (cardinality(f.outcomes) = 0 or s.outcomes && f.outcomes)
    and (cardinality(f.cities) = 0 or private.plain_words(p.city) = any (f.cities))
    and (cardinality(f.ufs) = 0 or upper(p.uf) = any (f.ufs))
    and (cardinality(f.professions) = 0 or private.plain_words(p.profession) = any (f.professions))
    and (f.age_min is null or s.age >= f.age_min)
    and (f.age_max is null or s.age <= f.age_max)
    and (f.active is null or s.active = f.active)
$$;
