-- The person of the Time a team command acts on, locked, in the caller's own firm (parity TR-062, TR-063): by its id,
-- or, for a member of the firm the Time has no row of yet, by the account (the row made now, as private.team_join
-- would). Raises not_found when neither is of the firm, so an id of another firm's person tells nothing.
create or replace function private.team_person_resolve(p_org uuid, p_id uuid) returns work.team_people
language plpgsql volatile security definer set search_path = ''
as $$
declare
  v work.team_people;
  m core.memberships;
begin
  select * into v from work.team_people t where t.id = p_id and t.org_id = p_org for update;
  if v.id is not null then
    return v;
  end if;
  select * into v from work.team_people t where t.user_id = p_id and t.org_id = p_org for update;
  if v.id is not null then
    return v;
  end if;
  select * into m from core.memberships x where x.org_id = p_org and x.user_id = p_id;
  if m.id is null then
    raise exception 'not_found' using errcode = 'P0002';
  end if;
  perform private.team_join(p_org, p_id, m.firm_function);
  select * into v from work.team_people t where t.user_id = p_id and t.org_id = p_org for update;
  return v;
end
$$;
