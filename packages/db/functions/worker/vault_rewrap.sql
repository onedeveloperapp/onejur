-- Replaces a sealed token with the same token sealed by a newer key (custody.rekey; parity ID-058), only if the seal
-- is still the one that was read (sealed by p_from_version): a token replaced meanwhile is left as it is. The seal
-- keeps its name. Recorded in the firm's trail. True when it was resealed.
create or replace function worker.vault_rewrap(
  p_org uuid,
  p_connection uuid,
  p_from_version integer,
  p_key_version integer,
  p_iv text,
  p_ciphertext text,
  p_tag text
) returns boolean
language plpgsql volatile security definer set search_path = ''
as $$
declare
  done uuid;
begin
  if p_key_version is null or p_from_version is null or p_key_version <= p_from_version then
    raise exception 'key_version_invalid' using errcode = '22023';
  end if;
  update custody.secrets s
  set key_version = p_key_version, iv = p_iv, ciphertext = p_ciphertext, auth_tag = p_tag, rewrapped_at = now()
  from core.connections c
  where s.connection_id = p_connection and s.org_id = p_org and s.scheme = 'vault' and s.key_version = p_from_version
    and c.id = s.connection_id and c.custody is null
  returning s.connection_id into done;
  if done is null then
    return false;
  end if;
  perform private.record_audit('core.vault_rewrapped', p_org, 'connection', p_connection::text,
    jsonb_build_object('from', p_from_version, 'to', p_key_version));
  return true;
end
$$;
