-- The firm's seats (parity ID-017): its people, its open invitations to join, the most the plan allows (null when it
-- sets none) and the plan's name. One row for a person of a firm at aal2, none otherwise.
create or replace function api.my_seats()
returns table (members integer, invitations integer, seats_max integer, plan_name text)
language sql stable security definer set search_path = ''
as $$
  select
    (select count(*)::int from core.memberships m where m.org_id = e.org_id),
    (select count(*)::int from core.invitations i
     where i.org_id = e.org_id and i.kind = 'join' and i.accepted_at is null and i.revoked_at is null
       and i.expires_at > now()),
    private.seats_max(e.org_id),
    p.name
  from core.firm_entitlements e
  join billing.plans p on p.key = e.plan_key
  where e.org_id = private.firm() and auth.uid() is not null and private.aal_ok()
$$;
