-- OneJur ends an account's access to the firm on the day of its exit (parity TR-063): its membership goes, as the
-- removal of a member does, and the trail and OneJur's work record it. Never the titular's; a manager's only when the
-- titular registered the exit (api.team_exit refuses it otherwise). Answers whether an access ended.
create or replace function private.team_access_end(p_person uuid) returns boolean
language plpgsql volatile security definer set search_path = ''
as $$
declare
  v work.team_people;
  m core.memberships;
begin
  select * into v from work.team_people t where t.id = p_person for update;
  if v.id is null or v.user_id is null or v.left_kind is distinct from 'registered' or v.access_ended_at is not null then
    return false;
  end if;
  perform private.team_lock(v.org_id);
  select * into m from core.memberships x where x.org_id = v.org_id and x.user_id = v.user_id for update;
  if m.id is null then
    update work.team_people set access_ended_at = now(), updated_at = now() where id = v.id;
    return false;
  end if;
  if m.role = 'owner' then
    return false;
  end if;
  update work.team_people set access_ended_at = now(), updated_at = now() where id = v.id;
  perform private.record_audit('work.team_access_ended', v.org_id, 'team_person', v.id::text,
    jsonb_build_object('membership', m.id, 'role', m.role, 'function', m.firm_function));
  perform private.record_work('work.team_access_ended', v.org_id, null, 'team_person', v.id::text);
  perform private.team_notify(v.org_id, 'equipe.bell.access_ended', 'access_ended:' || v.id::text,
    array[v.user_id]);
  delete from core.memberships where id = m.id;
  return true;
end
$$;
