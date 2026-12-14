-- Whether a person reads the whole firm in their morning's e-mail and their calendar link (parity TR-044, TR-045): a
-- sócio or the controladoria, or, in a firm with no sócio, who manages the firm account.
create or replace function private.agenda_whole_firm(p_org uuid, p_user uuid) returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1 from core.memberships m
    where m.org_id = p_org and m.user_id = p_user
      and (m.firm_function in ('socio', 'controladoria')
           or (m.role in ('owner', 'admin') and not exists (
             select 1 from core.memberships s where s.org_id = p_org and s.firm_function = 'socio')))
  )
$$;
