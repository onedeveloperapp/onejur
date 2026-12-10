-- The firm's open invitations to join (parity ID-017), for who manages it: the address, the role, the function, who
-- invited and until when. Empty for anybody else.
create or replace function api.team_invitations()
returns table (
  invitation_id uuid,
  email text,
  role core.firm_role,
  firm_function core.firm_function,
  inviter_name text,
  created_at timestamptz,
  expires_at timestamptz
)
language sql stable security definer set search_path = ''
as $$
  select i.id, i.email, i.role, i.firm_function, p.display_name, i.created_at, i.expires_at
  from core.invitations i
  left join core.profiles p on p.id = i.invited_by
  where i.org_id = private.firm() and i.kind = 'join'
    and i.accepted_at is null and i.revoked_at is null and i.expires_at > now()
    and auth.uid() is not null and private.aal_ok() and private.firm_role() in ('owner', 'admin')
  order by i.created_at desc
$$;
