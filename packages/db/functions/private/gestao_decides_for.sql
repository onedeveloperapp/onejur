-- Whether a person decides for their firm (as private.decides() says it of who reads): a sócio, or who manages the
-- firm account where nobody is a sócio. For the worker, which writes to each of them (the weekly summary, TR-080).
create or replace function private.gestao_decides_for(p_org uuid, p_user uuid) returns boolean
language sql stable security definer set search_path = ''
as $$
  select coalesce((
    select m.firm_function = 'socio'
        or (m.role in ('owner', 'admin')
            and not exists (select 1 from core.memberships s where s.org_id = m.org_id and s.firm_function = 'socio'))
    from core.memberships m
    where m.org_id = p_org and m.user_id = p_user
  ), false)
$$;
