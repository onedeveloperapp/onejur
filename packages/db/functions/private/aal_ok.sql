-- The second factor in the database (docs/PLANO.md 1.3, E10): who has a verified factor reads firm data only in a
-- session that used it (aal2). Called by the restrictive policy of every firm table, once per query.
create or replace function private.aal_ok() returns boolean
language sql stable
as $$
  select coalesce(auth.jwt() ->> 'aal', 'aal1') = 'aal2' or not private.has_verified_factor()
$$;
