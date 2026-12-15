-- The first day of a firm's books, or null while they are closed.
create or replace function private.finance_opened_on(p_org uuid) returns date
language sql stable security definer set search_path = ''
as $$
  select s.opened_on from fin.firm_settings s where s.org_id = p_org
$$;
