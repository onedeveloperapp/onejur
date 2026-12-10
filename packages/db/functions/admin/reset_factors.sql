-- The operator removes every second factor of a person who lost the device (parity OP-015; D4), at aal2, with a
-- reason of 8 to 500 characters: never their own (which would lock the support out without warning), never another
-- operator's (that is the emergency script, run as postgres: OP-054). The person's sessions end with the factors, so
-- the next sign-in asks for a new one before any page (D3). On the record with the factors found and removed, and on
-- the person's bell. Returns how many it removed.
create or replace function admin.reset_factors(p_user uuid, p_reason text) returns int
language plpgsql volatile security definer set search_path = ''
as $$
declare
  reason text := btrim(regexp_replace(coalesce(p_reason, ''), '\s+', ' ', 'g'));
  firm uuid;
  found_n int;
  removed int;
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
  if not exists (select 1 from auth.users u where u.id = p_user) then
    raise exception 'person_not_found' using errcode = 'P0002';
  end if;
  select m.org_id into firm from core.memberships m where m.user_id = p_user;
  select count(*)::int into found_n from auth.mfa_factors f where f.user_id = p_user;
  with gone as (delete from auth.mfa_factors f where f.user_id = p_user returning 1)
  select count(*)::int into removed from gone;
  delete from auth.sessions s where s.user_id = p_user;
  perform private.record_audit('admin.factors_reset', firm, 'person', p_user::text,
    jsonb_build_object('reason', reason, 'found', found_n, 'removed', removed));
  if firm is not null and removed > 0 then
    perform private.notify(p_user, firm, 'conta', 'identidade.factors_reset', 'factors_reset:' || p_user::text || ':'
      || extract(epoch from now())::bigint::text, jsonb_build_object('reason', reason), '/settings/seguranca');
  end if;
  return removed;
end
$$;
