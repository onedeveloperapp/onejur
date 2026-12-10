-- What the e-mail of an invitation writes (docs/PLANO.md 4.5): its words and a new link of its own, made only while
-- the invitation is open. No row when it was accepted, revoked or has expired: the e-mail is then skipped.
create or replace function worker.invitation_link(p_invitation uuid)
returns table (
  token text,
  email text,
  kind core.invitation_kind,
  firm_name text,
  inviter_name text,
  firm_function core.firm_function,
  role core.firm_role,
  expires_at timestamptz
)
language plpgsql volatile security definer set search_path = ''
as $$
begin
  return query
  select private.invitation_link(i.id), i.email, i.kind, coalesce(f.name, i.firm_name),
         case when i.kind = 'join' then p.display_name end, i.firm_function, i.role, i.expires_at
  from core.invitations i
  left join core.firms f on f.id = i.org_id
  left join core.profiles p on p.id = i.invited_by
  where i.id = p_invitation and i.accepted_at is null and i.revoked_at is null and i.expires_at > now();
end
$$;
