-- Whether the session the token names still exists, belongs to its person, is not past its end and the person is not
-- banned (docs/PLANO.md 4.3): a sign-out elsewhere, a ban or a removal is refused on the next request, even while the
-- token itself is still valid. A definer: the session roles never read auth.
create or replace function private.session_alive() returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1
    from auth.sessions s
    join auth.users u on u.id = s.user_id
    where s.id = nullif(auth.jwt() ->> 'session_id', '')::uuid
      and s.user_id = auth.uid()
      and (s.not_after is null or s.not_after > now())
      and (u.banned_until is null or u.banned_until <= now())
  )
$$;
