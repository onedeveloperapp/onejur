-- Whether auth.uid() has a verified second factor. A definer: the session roles never read auth.
create or replace function private.has_verified_factor() returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (select 1 from auth.mfa_factors f where f.user_id = auth.uid() and f.status = 'verified')
$$;
