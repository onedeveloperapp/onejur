-- The firm's category of a line of the platform's chart (its code), archived or not: what OneJur writes an entry or a
-- bill under when it is the one writing (a client's money, a transfer, a partner's fees, a case's fees).
create or replace function private.finance_category(p_org uuid, p_code text) returns uuid
language sql stable security definer set search_path = ''
as $$
  select c.id from fin.categories c where c.org_id = p_org and c.code = p_code
$$;
