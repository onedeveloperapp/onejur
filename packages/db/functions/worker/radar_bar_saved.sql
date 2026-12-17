-- The bar's table of lawyers per seccional, as ref.radar_read read it (parity MK-068): taken only whole, each of the 27
-- states once with its counts, as of today in Brasília (the bar counts every day at 00:01); the states' numbers are
-- written again, and the next reading is due tomorrow at 00:30 in Brasília. Returns how many states.
create or replace function worker.radar_bar_saved(p_counts jsonb) returns int
language plpgsql volatile security definer set search_path = ''
as $$
declare
  ufs text[] := private.radar_ufs();
  today date := private.brasilia_today();
  n int;
begin
  if jsonb_typeof(p_counts) is distinct from 'array' or jsonb_array_length(p_counts) <> 27
     or (select count(distinct c->>'uf') from jsonb_array_elements(p_counts) c where c->>'uf' = any (ufs)) <> 27
     or exists (select 1 from jsonb_array_elements(p_counts) c
                where not (c ? 'lawyers' and c ? 'interns' and c ? 'supplementary' and c ? 'foreignConsultants'
                           and c ? 'total')
                   or jsonb_typeof(c->'lawyers') <> 'number' or jsonb_typeof(c->'total') <> 'number') then
    raise exception 'radar_bar_incomplete';
  end if;
  insert into ref.radar_bar_counts as b (uf, lawyers, interns, supplementary, foreign_consultants, total, counted_on)
  select c->>'uf', (c->>'lawyers')::int, (c->>'interns')::int, (c->>'supplementary')::int,
         (c->>'foreignConsultants')::int, (c->>'total')::int, today
  from jsonb_array_elements(p_counts) c
  on conflict (uf) do update
    set lawyers = excluded.lawyers, interns = excluded.interns, supplementary = excluded.supplementary,
        foreign_consultants = excluded.foreign_consultants, total = excluded.total, counted_on = excluded.counted_on;
  get diagnostics n = row_count;
  perform private.radar_states_write();
  update ref.radar_sources
    set read_at = now(), outcome = 'read',
        next_at = ((today + 1)::timestamp + interval '30 minutes') at time zone 'America/Sao_Paulo'
    where source = 'oab';
  return n;
end
$$;
