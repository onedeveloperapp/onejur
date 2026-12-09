-- A kept file nothing names is taken back: its row first, its bytes after (ops.storage_remove), so bytes are never
-- removed from under a row that stays (parity CA-055). What names a file holds it by a foreign key with
-- `on delete restrict`: the delete that a reference refuses is the answer `in_use`, with no list kept by hand.
create or replace function worker.file_take_back(p_file uuid) returns text
language plpgsql volatile security definer set search_path = ''
as $$
declare
  f docs.files;
begin
  select * into f from docs.files x where x.id = p_file for update;
  if not found or f.state <> 'stored' then
    return 'nothing';
  end if;
  begin
    delete from docs.files where id = f.id;
  exception when foreign_key_violation then
    return 'in_use';
  end;
  perform private.record_audit('docs.file_taken_back', f.org_id, 'file', f.id::text,
    jsonb_build_object('purpose', f.purpose));
  perform private.enqueue('ops.storage_remove', f.bucket || ':' || f.path, f.org_id,
    jsonb_build_object('bucket', f.bucket, 'path', f.path), now());
  return 'taken_back';
end
$$;
