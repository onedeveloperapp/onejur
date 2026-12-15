-- Opens the firm's MNI credential for a batch a lawyer approved and OneJur's browser runs (the owner, 2026-12-15,
-- D53): the use kept in core.custody_uses with its batch and the seal it opened, and in the trail. Only a running
-- batch of the court's channel, of the court the credential is of. Answers the envelope with the use's id, or
-- {ok: false, code}.
create or replace function worker.mni_credential_open(p_org uuid, p_connection uuid, p_batch uuid) returns jsonb
language plpgsql volatile security definer set search_path = ''
as $$
declare
  c core.connections;
  s custody.secrets;
  made uuid;
begin
  select * into c from core.connections x where x.id = p_connection and x.org_id = p_org for update;
  if c.id is null or c.provider !~ '^mni[.][a-z0-9]{2,8}$' or c.custody is not null or c.owner_id is not null then
    return jsonb_build_object('ok', false, 'code', 'not_found');
  end if;
  if not exists (select 1 from filing.batches b where b.id = p_batch and b.org_id = p_org and b.way = 'mni'
                 and b.status = 'running' and 'mni.' || lower(split_part(b.system_key, ':', 1)) = c.provider) then
    return jsonb_build_object('ok', false, 'code', 'invalid_use');
  end if;
  if private.connection_expire(c.id) = 'expired' then
    return jsonb_build_object('ok', false, 'code', 'expired');
  end if;
  if c.status not in ('connected', 'error') then
    return jsonb_build_object('ok', false, 'code', c.status);
  end if;
  select * into s from custody.secrets x where x.connection_id = c.id;
  if s.connection_id is null or s.scheme <> 'court' then
    return jsonb_build_object('ok', false, 'code', 'no_secret');
  end if;
  insert into core.custody_uses (org_id, connection_id, owner_id, custody, provider, purpose, subject_id, seal_id)
  values (c.org_id, c.id, null, 'mni', c.provider, 'filing.mni', p_batch, s.seal_id)
  returning id into made;
  update core.connections x set last_used_at = now() where x.id = c.id;
  perform private.record_audit('mni.opened', c.org_id, 'connection', c.id::text,
    jsonb_build_object('provider', c.provider, 'use', made, 'batch', p_batch));
  return jsonb_build_object('ok', true, 'use_id', made,
    'envelope', jsonb_build_object('key_version', s.key_version, 'iv', s.iv, 'ciphertext', s.ciphertext,
      'tag', s.auth_tag, 'ephemeral_key', s.ephemeral_key));
end
$$;
