-- Whether who reads decides for their firm (parity ID-016; the owner, 2026-10-30): a sócio, or, in a firm where nobody
-- is a sócio, who manages the firm account. What is decided this way: who signs, what OneJur decides alone and, as the
-- modules come, what a partner decides in each. A definer, like private.firm_role().
create or replace function private.decides() returns boolean
language sql stable security definer set search_path = ''
as $$
  select coalesce((
    select m.firm_function = 'socio'
        or (m.role in ('owner', 'admin')
            and not exists (select 1 from core.memberships s where s.org_id = m.org_id and s.firm_function = 'socio'))
    from core.memberships m
    where m.user_id = auth.uid()
  ), false)
$$;
