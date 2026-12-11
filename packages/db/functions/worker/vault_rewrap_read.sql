-- The sealed token itself, for the rotation alone (custody.rekey; parity ID-058): no purpose, because it is opened
-- only to be sealed again under the newest key and never leaves the worker; never a custody. Null when it went.
create or replace function worker.vault_rewrap_read(p_org uuid, p_connection uuid) returns jsonb
language sql stable security definer set search_path = ''
as $$
  select jsonb_build_object('key_version', s.key_version, 'iv', s.iv, 'ciphertext', s.ciphertext, 'tag', s.auth_tag)
  from custody.secrets s
  join core.connections c on c.id = s.connection_id
  where s.connection_id = p_connection and s.org_id = p_org and s.scheme = 'vault' and c.custody is null
$$;
