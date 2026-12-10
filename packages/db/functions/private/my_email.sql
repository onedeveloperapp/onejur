-- The confirmed e-mail of auth.uid(), in lower case, or null while it is not confirmed. An invitation is accepted only
-- by the account whose confirmed address is the one invited (parity ID-015, ID-018). A definer: no session role reads
-- auth.
create or replace function private.my_email() returns text
language sql stable security definer set search_path = ''
as $$
  select lower(u.email) from auth.users u where u.id = auth.uid() and u.email_confirmed_at is not null
$$;
