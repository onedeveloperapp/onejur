-- The lawsuits the DJEN already shows of the firm that no case has (parity TB-033): from the publications the firm's
-- registrations brought, each number once, with its court, unit and class, how many publications and the days of the
-- first and the latest, and who each side is as the DJEN names them; to complete in the import's columns. For who works
-- the firm's lawsuits, never in a support visit.
create or replace function api.firm_djen_lawsuits() returns jsonb
language plpgsql stable security definer set search_path = ''
as $$
declare
  firm uuid := private.court_worker(array['socio', 'advogado', 'controladoria']::core.firm_function[]);
begin
  return (
    with seen as (
      select p.cnj, max(p.court) as court, count(*)::int as publications, min(p.available_on) as first_on,
             max(p.available_on) as last_on,
             (array_agg(p.unit order by p.available_on desc) filter (where p.unit is not null))[1] as unit,
             (array_agg(p.class_name order by p.available_on desc) filter (where p.class_name is not null))[1] as class_name,
             coalesce((array_agg(p.parties order by p.available_on desc)
                       filter (where jsonb_array_length(p.parties) > 0))[1], '[]'::jsonb) as parties
      from lawsuits.publications p
      where p.org_id = firm and p.cnj is not null and p.lawsuit_id is null and p.active
        and not exists (select 1 from lawsuits.lawsuits l where l.org_id = firm and l.cnj = p.cnj)
      group by p.cnj
    )
    select jsonb_build_object(
      'count', (select count(*) from seen),
      'rows', coalesce((select jsonb_agg(jsonb_build_object(
          'cnj', s.cnj, 'court', s.court, 'publications', s.publications, 'first_on', s.first_on, 'last_on', s.last_on,
          'unit', s.unit, 'class_name', s.class_name,
          'active', coalesce((select jsonb_agg(x ->> 'name') from jsonb_array_elements(s.parties) x
                              where x ->> 'side' = 'active'), '[]'::jsonb),
          'passive', coalesce((select jsonb_agg(x ->> 'name') from jsonb_array_elements(s.parties) x
                               where x ->> 'side' = 'passive'), '[]'::jsonb))
          order by s.last_on desc)
        from (select * from seen order by last_on desc limit 1000) s), '[]'::jsonb)));
end
$$;
