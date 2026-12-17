-- A source of the Radar that could not be read now (parity MK-068): what came of it is kept as its code, its numbers
-- stay as they were, and it is asked again later, the bar in six hours and the IBGE the next day.
create or replace function worker.radar_source_unread(p_source text, p_outcome text) returns void
language sql volatile security definer set search_path = ''
as $$
  update ref.radar_sources
    set outcome = case when p_outcome ~ '^[a-z0-9_]{1,40}$' then p_outcome else 'unavailable' end,
        next_at = now() + case when p_source = 'oab' then interval '6 hours' else interval '1 day' end
    where source = p_source
$$;
