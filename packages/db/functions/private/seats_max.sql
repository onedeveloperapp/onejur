-- The seats a firm may fill (members and open invitations to join), from what it may (core.firm_entitlements): the
-- plan's assentos_max, or null when it sets none. A definer, so a command reads it for its own firm only.
create or replace function private.seats_max(p_org uuid) returns integer
language sql stable security definer set search_path = ''
as $$
  select case when (e.limits ->> 'assentos_max') ~ '^[0-9]+$' and (e.limits ->> 'assentos_max')::int > 0
              then (e.limits ->> 'assentos_max')::int end
  from core.firm_entitlements e
  where e.org_id = p_org
$$;
