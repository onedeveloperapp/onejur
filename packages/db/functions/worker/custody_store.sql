-- Seals a lawyer's custody under the connection they started for themself (parity ID-059, ID-060). The envelope
-- arrives sealed: a cloud signature with VAULT_KEYS ('vault'), until the end its PSC gave, at most 7 days away; a court
-- login with the browser's public key ('court'), with the key made for that seal and no end of its own. `p_owner` is
-- the person the server acts for, which must be the lawyer the custody is of. A new seal replaces the old one and
-- starts its own record (seal_id). Returns stored, replaced or the refusal's code.
create or replace function worker.custody_store(
  p_org uuid,
  p_connection uuid,
  p_owner uuid,
  p_scheme text,
  p_key_version integer,
  p_iv text,
  p_ciphertext text,
  p_tag text,
  p_ephemeral_key text default null,
  p_expires_at timestamptz default null
) returns text
language plpgsql volatile security definer set search_path = ''
as $$
declare
  c core.connections;
  replaced boolean;
begin
  select * into c from core.connections x where x.id = p_connection and x.org_id = p_org for update;
  if c.id is null or c.owner_id is distinct from p_owner then
    return 'not_found';
  end if;
  if c.custody is null then
    return 'not_custody';
  end if;
  if c.status in ('disconnected', 'expired') then
    return c.status;
  end if;
  if p_scheme is distinct from (case c.custody when 'cloud_signature' then 'vault' else 'court' end)
     or (p_scheme = 'court') <> (p_ephemeral_key is not null) then
    return 'scheme';
  end if;
  if c.custody = 'cloud_signature' then
    if p_expires_at is null or p_expires_at <= now() then
      return 'already_expired';
    end if;
    if p_expires_at > now() + interval '7 days' then
      return 'too_long';
    end if;
  elsif p_expires_at is not null then
    return 'invalid_expiry';
  end if;
  replaced := exists (select 1 from custody.secrets s where s.connection_id = c.id);
  insert into custody.secrets (connection_id, org_id, scheme, key_version, iv, ciphertext, auth_tag, ephemeral_key)
  values (c.id, c.org_id, p_scheme, p_key_version, p_iv, p_ciphertext, p_tag, p_ephemeral_key)
  on conflict (connection_id) do update set
    scheme = excluded.scheme, key_version = excluded.key_version, iv = excluded.iv,
    ciphertext = excluded.ciphertext, auth_tag = excluded.auth_tag, ephemeral_key = excluded.ephemeral_key,
    seal_id = gen_random_uuid(), created_at = now(), rewrapped_at = null;
  update core.connections x
  set status = 'connected', connected_at = now(), expires_at = p_expires_at, last_error = null
  where x.id = c.id;
  if p_expires_at is not null then
    perform private.enqueue('core.connection_expire', c.id::text, c.org_id, '{}'::jsonb, p_expires_at);
  end if;
  -- A court login is checked by OneJur's browser as soon as it is sealed (parity TB-088).
  if c.custody = 'court_login' then
    perform private.enqueue('filing.login_check', c.id::text, c.org_id);
  end if;
  perform private.record_audit('custody.sealed', c.org_id, 'connection', c.id::text,
    jsonb_build_object('custody', c.custody, 'provider', c.provider, 'key_version', p_key_version,
      'replaced', replaced));
  return case when replaced then 'replaced' else 'stored' end;
end
$$;
