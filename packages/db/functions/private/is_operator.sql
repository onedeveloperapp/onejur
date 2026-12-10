-- Whether auth.uid() operates the platform (ops.operators; docs/PLANO.md 4.2, "O operador"). A definer: no session
-- role reads the operators.
create or replace function private.is_operator() returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (select 1 from ops.operators o where o.user_id = auth.uid() and o.removed_at is null)
$$;
