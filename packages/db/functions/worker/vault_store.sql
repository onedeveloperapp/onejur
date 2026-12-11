-- Seals the token of a connection a person started, or replaces it on a reconnection or a refresh (parity ID-058). The
-- envelope arrives sealed: the database never sees the token or the key. The firm comes with the connection, so work
-- for one firm cannot reach an account of another by a wrong id. A cut or expired account is started again by a
-- person (api.begin_connection), never brought back here; a custody is sealed only by its own door. A validity, when
-- the vendor gives one, is a kept instant: core.connection_expire discards the token then. Returns stored, replaced
-- or the refusal's code.
create or replace function worker.vault_store(
  p_org uuid,
  p_connection uuid,
  p_key_version integer,
  p_iv text,
  p_ciphertext text,
  p_tag text,
  p_expires_at timestamptz default null,
  p_metadata jsonb default null
) returns text
language plpgsql volatile security definer set search_path = ''
as $$
declare
  c core.connections;
  replaced boolean;
begin
  select * into c from core.connections x where x.id = p_connection and x.org_id = p_org for update;
  if c.id is null then
    return 'not_found';
  end if;
  if c.custody is not null then
    return 'custody';
  end if;
  if c.status in ('disconnected', 'expired') then
    return c.status;
  end if;
  if p_expires_at is not null and p_expires_at <= now() then
    return 'already_expired';
  end if;
  if p_metadata is not null and (jsonb_typeof(p_metadata) <> 'object' or private.jsonb_has_credential_key(p_metadata)) then
    return 'invalid_metadata';
  end if;
  replaced := exists (select 1 from custody.secrets s where s.connection_id = c.id);
  insert into custody.secrets (connection_id, org_id, scheme, key_version, iv, ciphertext, auth_tag)
  values (c.id, c.org_id, 'vault', p_key_version, p_iv, p_ciphertext, p_tag)
  on conflict (connection_id) do update set
    scheme = 'vault', key_version = excluded.key_version, iv = excluded.iv, ciphertext = excluded.ciphertext,
    auth_tag = excluded.auth_tag, ephemeral_key = null, seal_id = gen_random_uuid(), created_at = now(),
    rewrapped_at = null;
  update core.connections x
  set status = 'connected', connected_at = now(), expires_at = p_expires_at, last_error = null,
      metadata = coalesce(p_metadata, x.metadata)
  where x.id = c.id;
  if p_expires_at is not null then
    perform private.enqueue('core.connection_expire', c.id::text, c.org_id, '{}'::jsonb, p_expires_at);
  end if;
  perform private.record_audit('core.vault_sealed', c.org_id, 'connection', c.id::text,
    jsonb_build_object('provider', c.provider, 'key_version', p_key_version, 'replaced', replaced));
  return case when replaced then 'replaced' else 'stored' end;
end
$$;
