-- What an invitation's page shows by its token (parity ID-018), read by the server's own role before anyone signs
-- in: nothing is granted to anon. The link alone gives nothing: accepting asks the account whose confirmed address is
-- the one invited. The address goes back to the server, which masks it before the page; it never reaches the browser.
-- state: open, used, revoked or expired; no row when the token names no invitation.
create or replace function api.invitation_preview(p_token text)
returns table (
  invitation_id uuid,
  kind core.invitation_kind,
  state text,
  email text,
  firm_name text,
  inviter_name text,
  role core.firm_role,
  firm_function core.firm_function,
  expires_at timestamptz
)
language sql stable security definer set search_path = ''
as $$
  select i.id, i.kind,
         case
           when i.accepted_at is not null then 'used'
           when i.revoked_at is not null then 'revoked'
           when i.expires_at <= now() then 'expired'
           else 'open'
         end,
         i.email, coalesce(f.name, i.firm_name),
         case when i.kind = 'join' then p.display_name end,
         i.role, i.firm_function, i.expires_at
  from core.access_links l
  join core.invitations i on i.id::text = l.subject_id
  left join core.firms f on f.id = i.org_id
  left join core.profiles p on p.id = i.invited_by
  where l.token_hash = sha256(convert_to(coalesce(p_token, ''), 'UTF8'))
    and l.purpose = 'invitation' and l.subject_type = 'invitation'
$$;
