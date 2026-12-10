-- The membership a team command acts on, locked, in the caller's own firm; raises not_a_member when the person is not
-- in it, so an id of another firm's person tells nothing.
create or replace function private.team_member(p_org uuid, p_user uuid) returns core.memberships
language plpgsql volatile security definer set search_path = ''
as $$
declare
  target core.memberships;
begin
  select * into target from core.memberships m where m.org_id = p_org and m.user_id = p_user for update;
  if not found then
    raise exception 'not_a_member' using errcode = '22023';
  end if;
  return target;
end
$$;
