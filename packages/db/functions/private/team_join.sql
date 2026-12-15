-- An account joins a firm (parity TR-059): called by the commands that found a firm and accept an invitation, in their
-- transaction. The person the team was waiting for under the account's address (admitted with an invitation) takes the
-- account; an account that comes back takes its row again, its exit undone; else a row of its own, a partner's bond the
-- partner's. Answers the person of the Time.
create or replace function private.team_join(p_org uuid, p_user uuid, p_function core.firm_function) returns uuid
language plpgsql volatile security definer set search_path = ''
as $$
declare
  v_email text;
  v_shown text;
  v_id uuid;
  v_today date := private.brasilia_today();
begin
  select lower(u.email::text) into v_email from auth.users u where u.id = p_user;
  if v_email is not null and (v_email !~ '^[^@[:space:]]+@[^@[:space:]]+[.][^@[:space:]]+$' or char_length(v_email) > 254) then
    v_email := null;
  end if;
  select p.display_name into v_shown from core.profiles p where p.id = p_user;
  select t.id into v_id from work.team_people t
  where t.org_id = p_org and t.user_id is null and t.left_on is null and v_email is not null and t.email = v_email
  order by t.created_at desc
  limit 1
  for update;
  if v_id is not null then
    -- An exit of the same account before keeps its history as a person with no account.
    update work.team_people set user_id = null, updated_at = now()
    where org_id = p_org and user_id = p_user and id <> v_id;
    update work.team_people set user_id = p_user, updated_at = now() where id = v_id;
    return v_id;
  end if;
  update work.team_people t
  set left_on = null, left_kind = null, left_reason = null, left_by = null, access_ended_at = null,
      admitted_on = v_today, updated_at = now()
  where t.org_id = p_org and t.user_id = p_user
  returning t.id into v_id;
  if v_id is not null then
    return v_id;
  end if;
  insert into work.team_people (org_id, user_id, name, email, bond, admitted_on)
  values (p_org, p_user, private.team_name_of(v_shown, v_email), v_email,
          case when p_function = 'socio' then 'socio' end, v_today)
  returning id into v_id;
  return v_id;
end
$$;
