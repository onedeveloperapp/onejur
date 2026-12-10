-- The open invitations addressed to the person's confirmed e-mail (parity ID-015): to found the firm the operator
-- invited them to found, or to join a firm. Read at aal2 by a person in no firm; a definer, since the person is not in
-- the inviting firm yet, and it answers only what is addressed to them.
create or replace function api.my_invitations()
returns table (
  id uuid,
  kind core.invitation_kind,
  firm_name text,
  inviter_name text,
  role core.firm_role,
  firm_function core.firm_function,
  expires_at timestamptz
)
language sql stable security definer set search_path = ''
as $$
  select i.id, i.kind, coalesce(f.name, i.firm_name), p.display_name, i.role, i.firm_function, i.expires_at
  from core.invitations i
  left join core.firms f on f.id = i.org_id
  left join core.profiles p on p.id = i.invited_by and i.kind = 'join'
  where private.aal_ok()
    and i.email = private.my_email()
    and i.accepted_at is null and i.revoked_at is null and i.expires_at > now()
  order by i.kind, i.created_at desc
$$;
