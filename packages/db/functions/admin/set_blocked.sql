-- The operator blocks a person's account, or unblocks it (parity OP-014), at aal2, with a reason of 8 to 500
-- characters: never their own, never another operator's. Blocking marks the account banned in the login service and
-- ends every session of it in the same transaction, so the person's next request is refused (private.session_alive)
-- and the service refuses a new sign-in; unblocking lifts the ban, and the person signs in again. On the record with
-- the reason. Returns changed, or unchanged when the account already was as asked.
create or replace function admin.set_blocked(p_user uuid, p_blocked boolean, p_reason text) returns text
language plpgsql volatile security definer set search_path = ''
as $$
declare
  reason text := btrim(regexp_replace(coalesce(p_reason, ''), '\s+', ' ', 'g'));
  firm uuid;
  was boolean;
begin
  if not private.operator_ok() then
    raise exception 'not_operator' using errcode = '42501';
  end if;
  if char_length(reason) not between 8 and 500 then
    raise exception 'reason_invalid' using errcode = '22023';
  end if;
  if p_user is null or p_user = auth.uid() then
    raise exception 'act_self' using errcode = '42501';
  end if;
  if exists (select 1 from ops.operators o where o.user_id = p_user and o.removed_at is null) then
    raise exception 'act_operator' using errcode = '42501';
  end if;
  select coalesce(u.banned_until > now(), false) into was from auth.users u where u.id = p_user for update;
  if not found then
    raise exception 'person_not_found' using errcode = 'P0002';
  end if;
  if was = coalesce(p_blocked, false) then
    return 'unchanged';
  end if;
  select m.org_id into firm from core.memberships m where m.user_id = p_user;
  if p_blocked then
    -- The login service reads the ban as a time: a hundred years, the way it writes a ban with no end.
    update auth.users set banned_until = now() + interval '100 years' where id = p_user;
    delete from auth.sessions s where s.user_id = p_user;
    perform private.record_audit('admin.person_blocked', firm, 'person', p_user::text,
      jsonb_build_object('reason', reason));
  else
    update auth.users set banned_until = null where id = p_user;
    perform private.record_audit('admin.person_unblocked', firm, 'person', p_user::text,
      jsonb_build_object('reason', reason));
  end if;
  return 'changed';
end
$$;
