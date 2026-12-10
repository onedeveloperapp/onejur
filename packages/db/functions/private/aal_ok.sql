-- The second factor in the database (D3, accepted on 2026-12-10; docs/PLANO.md 1.3, E10): every person of a firm has
-- a verified factor, registered before founding or joining it, and reads firm data only in a session that used it
-- (aal2). Called by the restrictive policy of every firm table, once per query. A session at aal1 reads nothing of a
-- firm, whether its person has a factor to use (api.my_viewer says factor_due) or must register one (factor_missing).
create or replace function private.aal_ok() returns boolean
language sql stable
as $$
  select coalesce(auth.jwt() ->> 'aal', 'aal1') = 'aal2'
$$;
