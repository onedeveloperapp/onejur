-- A link by token: 24 random bytes, URL-safe; only its SHA-256 is kept, and the token is returned this once.
create or replace function private.access_link_create(
  p_purpose text,
  p_org uuid,
  p_subject_type text,
  p_subject_id text,
  p_expires_at timestamptz default null
) returns text
language plpgsql volatile security definer set search_path = ''
as $$
declare
  v_token text := translate(rtrim(encode(extensions.gen_random_bytes(24), 'base64'), '='), '+/', '-_');
begin
  if auth.uid() is not null and p_org is distinct from private.firm() then
    raise exception 'link_other_firm' using errcode = '42501';
  end if;
  insert into core.access_links (org_id, purpose, token_hash, subject_type, subject_id, expires_at, created_by)
  values (p_org, p_purpose, sha256(convert_to(v_token, 'UTF8')), p_subject_type, p_subject_id, p_expires_at, auth.uid());
  return v_token;
end
$$;
