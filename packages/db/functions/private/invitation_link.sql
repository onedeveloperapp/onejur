-- A link to an open invitation: a new token for it (one shown to copy, one in each e-mail), valid until the
-- invitation expires, kept only as a hash in core.access_links by subject, so revoking the invitation revokes every
-- link of it. Returns the token this once.
create or replace function private.invitation_link(p_invitation uuid) returns text
language plpgsql volatile security definer set search_path = ''
as $$
declare
  inv core.invitations;
begin
  select * into inv from core.invitations i
  where i.id = p_invitation and i.accepted_at is null and i.revoked_at is null and i.expires_at > now();
  if not found then
    raise exception 'invitation_not_open' using errcode = '22023';
  end if;
  return private.access_link_create('invitation', inv.org_id, 'invitation', inv.id::text, inv.expires_at);
end
$$;
