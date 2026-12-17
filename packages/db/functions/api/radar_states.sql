-- The Radar geral (parity MK-067): each state's lawyers, of the bar's latest day, and people, of the IBGE's latest
-- year, for anybody of a firm; counts only, never a person. {counted_on, year, states: [{uf, lawyers, population}]},
-- the states the bar counted, none before its first reading; a state's population is null until the IBGE's is read.
-- Null for whoever is not of a firm.
create or replace function api.radar_states() returns jsonb
language sql stable security definer set search_path = ''
as $$
  select case when auth.uid() is null or private.firm() is null then null else jsonb_build_object(
    'counted_on', (select max(s.counted_on) from ref.radar_states s where s.lawyers is not null),
    'year', (select max(s.year) from ref.radar_states s where s.population is not null),
    'states', coalesce((select jsonb_agg(jsonb_build_object('uf', s.uf, 'lawyers', s.lawyers,
                                                            'population', s.population) order by s.uf)
                        from ref.radar_states s where s.lawyers is not null), '[]'::jsonb)) end
$$;
