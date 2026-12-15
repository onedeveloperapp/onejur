-- OneJur's browser takes a batch the lawyer approved for the court's channel (the owner, 2026-12-15, D53; parity
-- TB-078), under a new number: one approved, or one whose runner went quiet for fifteen minutes. The channel as the
-- operator keeps it (the production address, the homologation's, the court's codes) and the firm's MNI credential. A
-- channel closed since, or a credential gone, stops the batch with why. Null when nothing is due.
create or replace function worker.mni_batch_start(p_batch uuid) returns jsonb
language plpgsql volatile security definer set search_path = ''
as $$
declare
  b filing.batches;
  m ref.machine_channels;
  v_conn uuid;
begin
  select * into b from filing.batches x where x.id = p_batch and x.way = 'mni' for update;
  if not found or not (b.status = 'approved'
                       or (b.status in ('running', 'waiting') and b.claimed_at < now() - interval '15 minutes')) then
    return null;
  end if;
  select * into m from ref.machine_channels x
  where x.channel = 'mni' and x.enabled and private.filing_system_key(x.court, x.system) = b.system_key;
  if m.court is null then
    perform private.screen_batch_stop(b.id, 'channel_closed');
    return null;
  end if;
  v_conn := private.mni_connection_of(b.org_id, b.system_key);
  if v_conn is null then
    perform private.screen_batch_stop(b.id, 'mni_credential_missing');
    return null;
  end if;
  update filing.batches set status = 'running', claims = claims + 1, claimed_at = now(), waiting_for = null,
    turn = 'platform'
  where id = b.id returning * into b;
  return jsonb_build_object(
    'batch_id', b.id, 'claim', b.claims, 'org_id', b.org_id, 'user_id', b.user_id, 'connection_id', v_conn,
    'court', m.court, 'system', m.system, 'version', m.version, 'endpoint', m.endpoint,
    'homologation_endpoint', m.homologation_endpoint, 'codes', m.codes);
end
$$;
