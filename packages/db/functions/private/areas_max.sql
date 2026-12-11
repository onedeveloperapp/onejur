-- The areas a firm may have, from what it may (core.firm_entitlements): the plan's areas_max, or null when it sets
-- none. A definer, so a command reads it for its own firm only.
create or replace function private.areas_max(p_org uuid) returns integer
language sql stable security definer set search_path = ''
as $$
  select case when (e.limits ->> 'areas_max') ~ '^[0-9]+$' and (e.limits ->> 'areas_max')::int > 0
              then (e.limits ->> 'areas_max')::int end
  from core.firm_entitlements e
  where e.org_id = p_org
$$;
