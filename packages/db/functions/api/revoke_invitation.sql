-- Revokes an open invitation of the firm (parity ID-017): who manages it; every link of it stops opening at once.
create or replace function api.revoke_invitation(p_invitation uuid) returns void
language plpgsql volatile security definer set search_path = ''
as $$
declare
  firm uuid := private.firm();
begin
  if auth.uid() is null or firm is null or not private.aal_ok() then
    raise exception 'no_firm' using errcode = '42501';
  end if;
  if private.firm_role() is null or private.firm_role() not in ('owner', 'admin') then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  update core.invitations i set revoked_at = now(), revoked_by = auth.uid()
  where i.id = p_invitation and i.org_id = firm and i.accepted_at is null and i.revoked_at is null;
  if not found then
    raise exception 'invitation_not_open' using errcode = '22023';
  end if;
  perform private.invitation_close(p_invitation);
  perform private.record_audit('core.invitation_revoked', firm, 'invitation', p_invitation::text);
end
$$;
