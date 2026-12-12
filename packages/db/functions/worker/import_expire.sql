-- A batch whose cases were never opened is forgotten when its days end (ops.import_expire; I: expires_at, written when
-- it began), its lines and the clients' data with them, and that is on the trail. Answers what it did.
create or replace function worker.import_expire(p_batch uuid) returns text
language plpgsql volatile security definer set search_path = ''
as $$
declare
  b ops.import_batches;
begin
  select * into b from ops.import_batches x where x.id = p_batch for update;
  if not found or b.state <> 'received' then
    return 'nothing';
  end if;
  if b.expires_at > now() then
    perform private.enqueue('ops.import_expire', b.id::text, b.org_id, '{}'::jsonb, b.expires_at);
    return 'not_due';
  end if;
  delete from ops.import_batches where id = b.id;
  perform private.attention_close('cases.import_half', b.org_id, 'import_batch', b.id::text);
  perform private.record_audit('cases.import_expired', b.org_id, 'import_batch', b.id::text,
    jsonb_build_object('lines', b.rows_total));
  return 'expired';
end
$$;
