-- Hands the firm to another of its people (parity ID-016, ID-019): the titular only, at aal2. The former titular stays
-- as an admin; leaving or being made a member is a later step of its own. The new titular is told on the bell.
create or replace function api.transfer_ownership(p_user uuid) returns void
language plpgsql volatile security definer set search_path = ''
as $$
declare
  firm uuid := private.firm();
  mine core.memberships;
  target core.memberships;
begin
  if auth.uid() is null or firm is null or not private.aal_ok() then
    raise exception 'no_firm' using errcode = '42501';
  end if;
  if private.firm_role() is distinct from 'owner' then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  perform private.team_lock(firm);
  mine := private.team_member(firm, auth.uid());
  target := private.team_member(firm, p_user);
  if target.id = mine.id then
    raise exception 'already_owner' using errcode = '22023';
  end if;
  update core.memberships set role = 'admin', updated_at = now() where id = mine.id;
  update core.memberships set role = 'owner', updated_at = now() where id = target.id;
  perform private.record_audit('core.ownership_transferred', firm, 'membership', target.id::text,
    jsonb_build_object('from', mine.user_id, 'to', target.user_id));
  perform private.notify(target.user_id, firm, 'equipe', 'identidade.bell.made_owner',
    'made_owner:' || target.id::text || ':' || extract(epoch from now())::bigint::text, '{}'::jsonb, '/equipe');
end
$$;
