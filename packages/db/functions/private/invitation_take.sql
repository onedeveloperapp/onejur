-- What founding or joining asks first (parity ID-015; D3): a live person, at aal2, in no firm, not an operator, and an
-- invitation of the kind asked, open, addressed to the person's confirmed e-mail. Locks the invitation, so two tries
-- of the same never both pass. Raises the code the screen says in words.
create or replace function private.invitation_take(p_invitation uuid, p_kind core.invitation_kind)
returns core.invitations
language plpgsql volatile security definer set search_path = ''
as $$
declare
  inv core.invitations;
  mine text;
begin
  if auth.uid() is null or not private.session_alive() then
    raise exception 'no_session' using errcode = '42501';
  end if;
  if not private.aal_ok() then
    raise exception 'factor_required' using errcode = '42501';
  end if;
  if private.is_operator() then
    raise exception 'operator_no_firm' using errcode = '42501';
  end if;
  if exists (select 1 from core.memberships m where m.user_id = auth.uid()) then
    raise exception 'already_in_firm' using errcode = '23505';
  end if;
  select * into inv from core.invitations i where i.id = p_invitation and i.kind = p_kind for update;
  if not found then
    raise exception 'invitation_not_found' using errcode = '22023';
  end if;
  if inv.accepted_at is not null then
    raise exception 'invitation_used' using errcode = '22023';
  end if;
  if inv.revoked_at is not null then
    raise exception 'invitation_revoked' using errcode = '22023';
  end if;
  if inv.expires_at <= now() then
    raise exception 'invitation_expired' using errcode = '22023';
  end if;
  mine := private.my_email();
  if mine is null then
    raise exception 'email_not_confirmed' using errcode = '42501';
  end if;
  if mine <> inv.email then
    raise exception 'invitation_other_email' using errcode = '42501';
  end if;
  return inv;
end
$$;
