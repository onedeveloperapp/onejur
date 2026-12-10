-- Closes the links of an invitation that was accepted or revoked: none of them opens anything any more.
create or replace function private.invitation_close(p_invitation uuid) returns void
language sql volatile security definer set search_path = ''
as $$
  update core.access_links l set revoked_at = now()
  where l.subject_type = 'invitation' and l.subject_id = p_invitation::text and l.revoked_at is null
$$;
