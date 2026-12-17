-- Who may sign an article of the firm's site (parity MK-059): a partner or a lawyer of the firm at the OAB who said yes
-- to appear on it and has not said no since.
create or replace function private.site_author_ok(p_org uuid, p_user uuid) returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1 from site.site_members m
    join core.memberships ms on ms.org_id = m.org_id and ms.user_id = m.user_id
    where m.org_id = p_org and m.user_id = p_user and m.agreed_at is not null and m.withdrawn_at is null
      and ms.firm_function in ('socio', 'advogado')
      and exists (select 1 from core.bar_registrations b where b.user_id = m.user_id))
$$;
