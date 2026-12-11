-- The address the person signs in with and the one they asked to change to, not confirmed yet (parity ID-039), read of
-- the sign-in service's own row, so neither waits for the token to be renewed. A definer: the session roles never read
-- auth. Only the caller's own.
create or replace function private.my_login() returns table (email text, email_pending text)
language sql stable security definer set search_path = ''
as $$
  select lower(u.email::text), nullif(lower(u.email_change::text), '')
  from auth.users u where u.id = auth.uid() and private.aal_ok()
$$;
