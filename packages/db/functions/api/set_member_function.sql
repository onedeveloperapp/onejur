-- Changes what a person does in the firm (parity ID-016, ID-019): who manages it; an admin changes their own function
-- and that of plain members, the titular anybody's. Returns changed or unchanged.
create or replace function api.set_member_function(p_user uuid, p_function core.firm_function) returns text
language plpgsql volatile security definer set search_path = ''
as $$
declare
  firm uuid := private.firm();
  mine core.firm_role := private.firm_role();
  target core.memberships;
begin
  if auth.uid() is null or firm is null or not private.aal_ok() then
    raise exception 'no_firm' using errcode = '42501';
  end if;
  if mine is null or mine not in ('owner', 'admin') then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  if p_function is null then
    raise exception 'function_required' using errcode = '22023';
  end if;
  perform private.team_lock(firm);
  target := private.team_member(firm, p_user);
  if mine = 'admin' and target.user_id <> auth.uid() and target.role <> 'member' then
    raise exception 'only_owner_changes_managers' using errcode = '42501';
  end if;
  if target.firm_function = p_function then
    return 'unchanged';
  end if;
  update core.memberships set firm_function = p_function, updated_at = now() where id = target.id;
  perform private.record_audit('core.member_function_changed', firm, 'membership', target.id::text,
    jsonb_build_object('user', target.user_id, 'from', target.firm_function, 'to', p_function));
  return 'changed';
end
$$;
