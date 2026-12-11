-- The sealed token of a connection, for the server or the worker to open with its key (parity ID-058). Every read is
-- recorded with what it is for (whatsapp.send), so a caller reads once per batch of work, never once per message. A
-- token whose validity ended is discarded here and nothing is returned. A lawyer's custody is never read by this
-- general door: it opens only for a use declared first, by its own (ID-059, ID-060).
create or replace function worker.vault_read(p_org uuid, p_connection uuid, p_purpose text) returns jsonb
language plpgsql volatile security definer set search_path = ''
as $$
declare
  c core.connections;
  s custody.secrets;
begin
  if p_purpose is null or p_purpose !~ '^[a-z][a-z0-9_.-]{2,63}$' then
    raise exception 'purpose_invalid' using errcode = '22023';
  end if;
  select * into c from core.connections x where x.id = p_connection and x.org_id = p_org for update;
  if c.id is null then
    return jsonb_build_object('ok', false, 'code', 'not_found');
  end if;
  if c.custody is not null then
    return jsonb_build_object('ok', false, 'code', 'custody');
  end if;
  if private.connection_expire(c.id) = 'expired' then
    return jsonb_build_object('ok', false, 'code', 'expired');
  end if;
  if c.status not in ('connected', 'error') then
    return jsonb_build_object('ok', false, 'code', c.status);
  end if;
  select * into s from custody.secrets x where x.connection_id = c.id;
  if s.connection_id is null or s.scheme <> 'vault' then
    return jsonb_build_object('ok', false, 'code', 'no_secret');
  end if;
  update core.connections x set last_used_at = now() where x.id = c.id;
  perform private.record_audit('core.vault_read', c.org_id, 'connection', c.id::text,
    jsonb_build_object('provider', c.provider, 'purpose', p_purpose));
  return jsonb_build_object(
    'ok', true,
    'org_id', c.org_id,
    'provider', c.provider,
    'external_id', c.external_id,
    'status', c.status,
    'expires_at', c.expires_at,
    'envelope', jsonb_build_object('key_version', s.key_version, 'iv', s.iv, 'ciphertext', s.ciphertext,
      'tag', s.auth_tag)
  );
end
$$;
