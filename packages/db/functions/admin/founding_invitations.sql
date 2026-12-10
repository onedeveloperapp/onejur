-- The operator's list of invitations to found a firm, newest first (parity OP-001): the address, the name, when it
-- ends and where it stands; once accepted, the firm it became. The account, never a firm's content (D43).
create or replace function admin.founding_invitations()
returns table (
  id uuid,
  email text,
  firm_name text,
  state text,
  created_at timestamptz,
  expires_at timestamptz,
  firm_id uuid
)
language plpgsql stable security definer set search_path = ''
as $$
begin
  if not private.operator_ok() then
    raise exception 'not_operator' using errcode = '42501';
  end if;
  return query
  select i.id, i.email, i.firm_name,
         case
           when i.accepted_at is not null then 'used'
           when i.revoked_at is not null then 'revoked'
           when i.expires_at <= now() then 'expired'
           else 'open'
         end,
         i.created_at, i.expires_at,
         (select m.org_id from core.memberships m where m.user_id = i.accepted_by and m.role = 'owner')
  from core.invitations i
  where i.kind = 'found'
  order by i.created_at desc
  limit 200;
end
$$;
