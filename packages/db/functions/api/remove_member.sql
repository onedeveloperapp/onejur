-- Takes a person out of the firm (parity ID-019): the titular removes anybody but themself, an admin plain members;
-- nobody removes themself here (api.leave_firm), and the titular is never removed. Who manages the firm is told on the
-- bell. The person's next request finds no firm and goes to /comecar.
create or replace function api.remove_member(p_user uuid) returns void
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
  perform private.team_lock(firm);
  target := private.team_member(firm, p_user);
  if target.user_id = auth.uid() then
    raise exception 'use_leave' using errcode = '22023';
  end if;
  if target.role = 'owner' then
    raise exception 'owner_cannot_be_removed' using errcode = '42501';
  end if;
  if mine = 'admin' and target.role <> 'member' then
    raise exception 'only_owner_changes_managers' using errcode = '42501';
  end if;
  perform private.record_audit('core.member_removed', firm, 'membership', target.id::text,
    jsonb_build_object('user', target.user_id, 'role', target.role, 'function', target.firm_function));
  perform private.team_notify(firm, 'identidade.bell.member_removed', 'member_removed:' || target.id::text,
    array[auth.uid(), target.user_id]);
  -- The Time keeps the person, their access ended today as an account taken out of the firm (F11, TR-059).
  perform private.team_left(firm, target.user_id, 'account_removed');
  delete from core.memberships where id = target.id;
end
$$;
