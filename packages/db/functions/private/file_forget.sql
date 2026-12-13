-- A file of the firm forgotten once what it was sent for is done (parity IA-055: the document a model was made from):
-- its row first, its bytes after (ops.storage_remove), as worker.file_take_back does. A file something still names is
-- kept, and left to that. Returns whether it was forgotten.
create or replace function private.file_forget(p_file uuid) returns boolean
language plpgsql volatile security definer set search_path = ''
as $$
declare
  f docs.files;
begin
  select * into f from docs.files x where x.id = p_file for update;
  if not found then
    return false;
  end if;
  begin
    delete from docs.files where id = f.id;
  exception when foreign_key_violation then
    return false;
  end;
  perform private.record_audit('docs.file_forgotten', f.org_id, 'file', f.id::text,
    jsonb_build_object('purpose', f.purpose));
  perform private.enqueue('ops.storage_remove', f.bucket || ':' || f.path, f.org_id,
    jsonb_build_object('bucket', f.bucket, 'path', f.path), now());
  return true;
end
$$;
