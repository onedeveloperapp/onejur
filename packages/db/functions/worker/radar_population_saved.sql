-- The IBGE's estimate of each municipality's population, as ref.radar_read read it (parity MK-068): taken only when it
-- covers the 27 states, written over the year before, the states' numbers written again; the next reading is due in a
-- month. Returns how many municipalities.
create or replace function worker.radar_population_saved(p_year int, p_towns jsonb) returns int
language plpgsql volatile security definer set search_path = ''
as $$
declare
  n int;
begin
  if p_year is null or p_year not between 2000 and 2100 or jsonb_typeof(p_towns) is distinct from 'array'
     or (select count(distinct t->>'uf') from jsonb_array_elements(p_towns) t
         where t->>'uf' = any (private.radar_ufs())) <> 27 then
    raise exception 'radar_population_incomplete';
  end if;
  delete from ref.radar_population where true;
  insert into ref.radar_population (ibge_code, uf, municipality, population, year)
  select distinct on ((t->>'ibgeCode')::int) (t->>'ibgeCode')::int, t->>'uf', t->>'municipality',
         (t->>'population')::int, p_year
  from jsonb_array_elements(p_towns) t
  where t->>'uf' = any (private.radar_ufs()) and (t->>'ibgeCode') ~ '^\d{7}$'
    and (t->>'population') ~ '^\d{1,9}$' and (t->>'population')::int > 0
    and char_length(t->>'municipality') between 2 and 120;
  get diagnostics n = row_count;
  perform private.radar_states_write();
  update ref.radar_sources set read_at = now(), outcome = 'read', next_at = now() + interval '1 month'
    where source = 'ibge';
  return n;
end
$$;
