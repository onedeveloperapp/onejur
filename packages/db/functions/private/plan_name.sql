-- The name of a plan, for the frame's indicator (parity ID-057): the plans are the platform's reference, not a firm's
-- data, and a person reads no table of billing, so the name is given by key here.
create or replace function private.plan_name(p_key text) returns text
language sql stable security definer set search_path = ''
as $$
  select p.name from billing.plans p where p.key = p_key
$$;
