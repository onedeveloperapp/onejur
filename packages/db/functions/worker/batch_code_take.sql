-- Hands OneJur's browser the court's code of a batch, once, and forgets it (parity ID-060): null when none was typed,
-- it was taken, its two minutes ended, or it is of another firm or login.
create or replace function worker.batch_code_take(p_org uuid, p_connection uuid, p_batch uuid) returns jsonb
language plpgsql volatile security definer set search_path = ''
as $$
declare
  b custody.batch_codes;
begin
  delete from custody.batch_codes x
  where x.batch_id = p_batch and x.org_id = p_org and x.connection_id = p_connection
  returning * into b;
  if b.batch_id is null or b.expires_at <= now() then
    return null;
  end if;
  perform private.record_audit('custody.code_taken', b.org_id, 'connection', b.connection_id::text,
    jsonb_build_object('batch', b.batch_id));
  return jsonb_build_object('key_version', b.key_version, 'ephemeral_key', b.ephemeral_key, 'iv', b.iv,
    'ciphertext', b.ciphertext, 'tag', b.auth_tag);
end
$$;
