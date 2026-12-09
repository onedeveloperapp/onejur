-- The firm of auth.uid()'s membership, or null. A definer, so the policies that call it through private.firm() do not
-- recurse into the policy of core.memberships; never exposed, with an empty search_path.
create or replace function private.firm_of_user() returns uuid
language sql stable security definer set search_path = ''
as $$
  select m.org_id from core.memberships m where m.user_id = auth.uid()
$$;
