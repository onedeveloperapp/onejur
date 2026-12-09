-- A reservation whose time ended without a measure is forgotten, and whatever bytes reached its path are removed
-- (ops.storage_remove), parity CA-056. While its measure is due or running (the person finished at the last moment),
-- the expiry waits ten minutes for it. Answers what it did.
create or replace function worker.reservation_expire(p_file uuid) returns text
language plpgsql volatile security definer set search_path = ''
as $$
declare
  f docs.files;
begin
  select * into f from docs.files x where x.id = p_file for update;
  if not found or f.state <> 'reserved' then
    return 'nothing';
  end if;
  if f.reserved_until > now() then
    perform private.enqueue('docs.expire_reservation', f.id::text, f.org_id, '{}'::jsonb, f.reserved_until);
    return 'not_due';
  end if;
  if exists (
    select 1 from ops.jobs j
    where j.kind = 'docs.file_measure' and j.key = f.id::text and j.state in ('queued', 'running')
  ) then
    perform private.enqueue('docs.expire_reservation', f.id::text, f.org_id, '{}'::jsonb, now() + interval '10 minutes');
    return 'measuring';
  end if;
  delete from docs.files where id = f.id;
  perform private.record_audit('docs.file_expired', f.org_id, 'file', f.id::text,
    jsonb_build_object('purpose', f.purpose));
  perform private.enqueue('ops.storage_remove', f.bucket || ':' || f.path, f.org_id,
    jsonb_build_object('bucket', f.bucket, 'path', f.path), now());
  return 'expired';
end
$$;
