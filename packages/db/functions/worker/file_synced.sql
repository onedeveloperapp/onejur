-- A file of a firm is copied outside, under its object, by the run of the night.
create or replace function worker.file_synced(p_file uuid, p_bucket text, p_path text, p_key text, p_bytes bigint, p_run bigint)
returns void
language sql volatile security definer set search_path = ''
as $$
  insert into ops.file_sync (file_id, bucket, path, object_key, bytes, run_id)
  values (p_file, p_bucket, p_path, p_key, p_bytes, p_run)
  on conflict (file_id) do nothing
$$;
