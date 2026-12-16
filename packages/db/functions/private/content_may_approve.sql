-- Whether a person may approve the firm's pieces of the Conteúdo (parity MK-045): a partner or a lawyer of the firm,
-- registered at the OAB, and one of those the firm listed when it listed any.
create or replace function private.content_may_approve(p_org uuid, p_user uuid) returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1 from core.memberships m
    where m.org_id = p_org and m.user_id = p_user and m.firm_function in ('socio', 'advogado')
      and exists (select 1 from core.bar_registrations b where b.user_id = p_user)
      and coalesce((select s.approvers = 'any_lawyer' or p_user = any (s.approver_ids)
                    from mkt.settings s where s.org_id = p_org), true))
$$;
