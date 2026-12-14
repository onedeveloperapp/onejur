-- The stand-in of the DJEN by a lawsuit's number (docs/PLANO.md F6): what the walks wrote of that number, whoever it was
-- addressed to, oldest first, one communication once. The worker calls it only outside production.
create or replace function worker.djen_stand_in_process(p_cnj text) returns jsonb
language sql stable security definer set search_path = ''
as $$
  select coalesce(jsonb_agg(x.communication order by x.communication ->> 'availableOn'), '[]'::jsonb)
  from (select distinct on (s.communication ->> 'hash') s.communication
        from lawsuits.djen_stand_in s
        where regexp_replace(coalesce(s.communication ->> 'cnj', ''), '\D', '', 'g') = regexp_replace(p_cnj, '\D', '', 'g')
        order by s.communication ->> 'hash', s.id) x
$$;
