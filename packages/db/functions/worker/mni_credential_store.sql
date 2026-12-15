-- Seals the firm's MNI credential under the connection who manages the firm started (the owner, 2026-12-15, D53;
-- parity TB-009, TB-A01). The only door of the vault that takes a credential of the firm: the envelope arrives sealed
-- with the browser's public key ('court'), so the app that took it cannot read it back, and only OneJur's browser
-- opens it, for a batch a lawyer approved. `p_actor` is the person the server acts for, who started the connection
-- and still manages the firm. A certificate lives until its own end; an identifier and password have none. The details
-- kept beside it (its kind, the holder and the CNPJ of a certificate) are never a secret. Returns stored, replaced or
-- the refusal's code.
create or replace function worker.mni_credential_store(
  p_org uuid,
  p_connection uuid,
  p_actor uuid,
  p_key_version integer,
  p_iv text,
  p_ciphertext text,
  p_tag text,
  p_ephemeral_key text,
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
  if c.id is null or c.provider !~ '^mni[.][a-z0-9]{2,8}$' or c.custody is not null or c.owner_id is not null then
    return 'not_found';
  end if;
  if c.connected_by is distinct from p_actor
     or not exists (select 1 from core.memberships m where m.user_id = p_actor and m.org_id = c.org_id
                    and m.role in ('owner', 'admin')) then
    return 'not_allowed';
  end if;
  if c.status in ('disconnected', 'expired') then
    return c.status;
  end if;
  if p_ephemeral_key is null then
    return 'scheme';
  end if;
  if p_expires_at is not null and p_expires_at <= now() then
    return 'already_expired';
  end if;
  if p_metadata is not null and (jsonb_typeof(p_metadata) <> 'object' or private.jsonb_has_credential_key(p_metadata)) then
    return 'invalid_metadata';
  end if;
  replaced := exists (select 1 from custody.secrets s where s.connection_id = c.id);
  insert into custody.secrets (connection_id, org_id, scheme, key_version, iv, ciphertext, auth_tag, ephemeral_key)
  values (c.id, c.org_id, 'court', p_key_version, p_iv, p_ciphertext, p_tag, p_ephemeral_key)
  on conflict (connection_id) do update set
    scheme = 'court', key_version = excluded.key_version, iv = excluded.iv, ciphertext = excluded.ciphertext,
    auth_tag = excluded.auth_tag, ephemeral_key = excluded.ephemeral_key, seal_id = gen_random_uuid(),
    created_at = now(), rewrapped_at = null;
  update core.connections x
  set status = 'connected', connected_at = now(), expires_at = p_expires_at, last_error = null,
      metadata = coalesce(p_metadata, '{}'::jsonb)
  where x.id = c.id;
  if p_expires_at is not null then
    perform private.enqueue('core.connection_expire', c.id::text, c.org_id, '{}'::jsonb, p_expires_at);
  end if;
  perform private.record_audit('mni.sealed', c.org_id, 'connection', c.id::text,
    jsonb_strip_nulls(jsonb_build_object('provider', c.provider, 'kind', p_metadata ->> 'kind',
      'key_version', p_key_version, 'replaced', replaced)));
  return case when replaced then 'replaced' else 'stored' end;
end
$$;
