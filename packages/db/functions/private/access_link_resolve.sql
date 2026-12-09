-- What a token opens, once per request: the link, if it exists, is not revoked and has not expired. A page by token
-- calls it through its own definer; nobody reads the hashes.
create or replace function private.access_link_resolve(p_token text)
returns table (id uuid, org_id uuid, purpose text, subject_type text, subject_id text)
language sql stable security definer set search_path = ''
as $$
  select l.id, l.org_id, l.purpose, l.subject_type, l.subject_id
  from core.access_links l
  where l.token_hash = sha256(convert_to(coalesce(p_token, ''), 'UTF8'))
    and l.revoked_at is null
    and (l.expires_at is null or l.expires_at > now())
$$;
