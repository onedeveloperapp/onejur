-- Makes a member an admin, or an admin a member (parity ID-016, ID-019): the titular only, who decides who manages the
-- firm account. The titular's own role moves only by transferring the firm. Returns changed or unchanged.
create or replace function api.set_member_role(p_user uuid, p_role core.firm_role) returns text
language plpgsql volatile security definer set search_path = ''
as $$
declare
  firm uuid := private.firm();
  target core.memberships;
begin
  if auth.uid() is null or firm is null or not private.aal_ok() then
    raise exception 'no_firm' using errcode = '42501';
  end if;
  if private.firm_role() is distinct from 'owner' then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  if p_role is null or p_role = 'owner' then
    raise exception 'role_invalid' using errcode = '22023';
  end if;
  perform private.team_lock(firm);
  target := private.team_member(firm, p_user);
  if target.role = 'owner' then
    raise exception 'owner_is_transferred' using errcode = '22023';
  end if;
  if target.role = p_role then
    return 'unchanged';
  end if;
  update core.memberships set role = p_role, updated_at = now() where id = target.id;
  perform private.record_audit('core.member_role_changed', firm, 'membership', target.id::text,
    jsonb_build_object('user', target.user_id, 'from', target.role, 'to', p_role));
  return 'changed';
end
$$;
