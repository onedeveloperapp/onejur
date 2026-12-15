-- The object of a dump kept outside, for a download link of an hour the server signs (parity OP-033): the operator at
-- aal2 alone, only a dump done and not yet removed. The object is encrypted to the owner's disaster key and the
-- drill's: whoever downloads it holds ciphertext. Audited. Answers {object_key, place, name}.
create or replace function admin.backup_link(p_run bigint) returns jsonb
language plpgsql volatile security definer set search_path = ''
as $$
declare
  r ops.backup_runs;
begin
  if not private.operator_ok() then
    raise exception 'not_operator' using errcode = '42501';
  end if;
  select * into r from ops.backup_runs x
  where x.id = p_run and x.kind = 'dump' and x.state = 'done' and x.removed_at is null;
  if not found then
    raise exception 'backup_not_found' using errcode = 'P0002';
  end if;
  perform private.record_audit('admin.backup_downloaded', null, 'backup_run', r.id::text,
    jsonb_build_object('place', r.place, 'bytes', r.bytes));
  return jsonb_build_object('object_key', r.object_key, 'place', r.place,
    'name', 'copia-' || to_char(r.started_at at time zone 'America/Sao_Paulo', 'YYYY-MM-DD-HH24MI') || '.dump.age');
end
$$;
