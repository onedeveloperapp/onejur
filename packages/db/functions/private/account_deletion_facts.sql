-- What deleting a person's account takes with it (parity OP-016; D10), read by the operator's preview and again by the
-- deletion itself: the person, the firm she is in, whether the firm goes with her (she is its only person) or stays
-- (she leaves it), the subscription in course of a firm that goes, which the provider ends first, and what the firm
-- holds. `refusal` is why the deletion is refused, when it is: the operator's own account (act_self), another
-- operator's (act_operator), or the titular of a firm with other people (owner_with_others), who passes the titularity
-- in the firm's team first. Null when the account does not exist.
create or replace function private.account_deletion_facts(p_user uuid) returns jsonb
language plpgsql stable security definer set search_path = ''
as $$
declare
  person record;
  membership record;
  members integer := 0;
  goes boolean := false;
  refusal text;
  sub jsonb;
  files integer := 0;
  invitations integer := 0;
begin
  select u.id, lower(u.email) as email, p.display_name as name, u.created_at, u.last_sign_in_at
    into person
  from auth.users u left join core.profiles p on p.id = u.id
  where u.id = p_user;
  if not found then
    return null;
  end if;
  select m.org_id, m.role::text as role, f.name into membership
  from core.memberships m join core.firms f on f.id = m.org_id
  where m.user_id = p_user;
  if membership.org_id is not null then
    select count(*)::int into members from core.memberships m where m.org_id = membership.org_id;
    goes := members = 1;
  end if;
  refusal := case
    when p_user = auth.uid() then 'act_self'
    when exists (select 1 from ops.operators o where o.user_id = p_user and o.removed_at is null) then 'act_operator'
    when membership.role = 'owner' and members > 1 then 'owner_with_others'
  end;
  if goes then
    select jsonb_build_object('id', s.id, 'status', s.status, 'provider', s.provider,
             'provider_subscription_id', s.provider_subscription_id, 'plan_name', pl.name)
      into sub
    from billing.subscriptions s join billing.plans pl on pl.key = s.plan_key
    where s.org_id = membership.org_id and s.status in ('checkout', 'active', 'past_due');
    select count(*)::int into files from docs.files f where f.org_id = membership.org_id;
    select count(*)::int into invitations from core.invitations i
    where i.org_id = membership.org_id and i.accepted_at is null and i.revoked_at is null and i.expires_at > now();
  end if;
  return jsonb_build_object(
    'user_id', person.id,
    'email', person.email,
    'name', person.name,
    'created_at', person.created_at,
    'last_sign_in_at', person.last_sign_in_at,
    'refusal', refusal,
    'firm', case when membership.org_id is null then null else jsonb_build_object(
      'id', membership.org_id, 'name', membership.name, 'role', membership.role, 'members', members, 'goes', goes)
    end,
    'subscription', sub,
    'files', files,
    'invitations', invitations
  );
end
$$;
