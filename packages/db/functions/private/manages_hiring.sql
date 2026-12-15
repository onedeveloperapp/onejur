-- Whether who reads manages the firm's selection (parity TR-067; the canvas of 2026-12-03): who manages the firm (the
-- titular or an administrator) and the partners. They see every vacancy, the talent bank, and write the vacancies.
-- A definer, like private.firm_role().
create or replace function private.manages_hiring() returns boolean
language sql stable security definer set search_path = ''
as $$
  select coalesce((
    select m.role in ('owner', 'admin') or m.firm_function = 'socio'
    from core.memberships m
    where m.user_id = auth.uid()
  ), false)
$$;
