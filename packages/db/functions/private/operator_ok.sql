-- The fence of every function of admin (docs/PLANO.md 4.2): an operator, in a live session that used the second
-- factor. The server takes the role operator only then (src/infra/db.ts), and each admin function asks again, so a
-- token at aal1 is refused even if the role were taken by mistake (the generated test sends one to each of them).
create or replace function private.operator_ok() returns boolean
language sql stable security definer set search_path = ''
as $$
  select auth.uid() is not null
     and coalesce(auth.jwt() ->> 'aal', 'aal1') = 'aal2'
     and private.is_operator()
     and private.session_alive()
$$;
