-- The Radar's numbers of each state (parity MK-067): the bar's lawyers of its latest day and the sum of the IBGE's
-- estimate of the state's municipalities, written again when a source changes, so the screen reads 27 rows and never
-- adds 5,571. A row changes only when one of its numbers did.
create or replace function private.radar_states_write() returns void
language sql volatile security definer set search_path = ''
as $$
  insert into ref.radar_states as s (uf, lawyers, population, counted_on, year, written_at)
  select u.uf, b.lawyers, p.population, b.counted_on, p.year, now()
  from (select uf from ref.radar_bar_counts union select uf from ref.radar_population) u
  left join ref.radar_bar_counts b on b.uf = u.uf
  left join (select uf, sum(population)::bigint as population, max(year) as year
             from ref.radar_population group by uf) p on p.uf = u.uf
  on conflict (uf) do update
    set lawyers = excluded.lawyers, population = excluded.population, counted_on = excluded.counted_on,
        year = excluded.year, written_at = now()
    where (s.lawyers, s.population, s.counted_on, s.year)
      is distinct from (excluded.lawyers, excluded.population, excluded.counted_on, excluded.year)
$$;
