-- The stand-in of the DJEN for development (docs/PLANO.md F6, pronto 4): what the test court and the walks wrote for a
-- registration, made available within the days asked, oldest first. The worker calls it only outside production.
create or replace function worker.djen_stand_in(p_uf text, p_number text, p_since date, p_until date) returns jsonb
language sql stable security definer set search_path = ''
as $$
  select coalesce(jsonb_agg(s.communication order by s.communication ->> 'availableOn', s.id), '[]'::jsonb)
  from lawsuits.djen_stand_in s
  where s.uf = p_uf and s.number = p_number
    and (s.communication ->> 'availableOn') between p_since::text and p_until::text
$$;
