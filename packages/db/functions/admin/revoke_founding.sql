-- The operator revokes an open invitation to found a firm; every link of it stops opening at once.
create or replace function admin.revoke_founding(p_invitation uuid) returns void
language plpgsql volatile security definer set search_path = ''
as $$
begin
  if not private.operator_ok() then
    raise exception 'not_operator' using errcode = '42501';
  end if;
  update core.invitations i set revoked_at = now(), revoked_by = auth.uid()
  where i.id = p_invitation and i.kind = 'found' and i.accepted_at is null and i.revoked_at is null;
  if not found then
    raise exception 'invitation_not_open' using errcode = '22023';
  end if;
  perform private.invitation_close(p_invitation);
  perform private.record_audit('core.founding_revoked', null, 'invitation', p_invitation::text);
end
$$;
