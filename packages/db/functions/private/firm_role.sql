-- The account role of auth.uid() in its firm (owner, admin, member), or null. A definer, like private.firm_of_user().
create or replace function private.firm_role() returns core.firm_role
language sql stable security definer set search_path = ''
as $$
  select m.role from core.memberships m where m.user_id = auth.uid()
$$;
