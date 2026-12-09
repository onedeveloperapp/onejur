-- What the worker needs to measure a file still reserved: where its bytes are and the largest size its purpose takes.
-- Nothing when the file is gone or was measured already.
create or replace function worker.file_measuring(p_file uuid)
returns table (bucket text, path text, max_bytes bigint)
language sql stable security definer set search_path = ''
as $$
  select f.bucket, f.path, r.max_bytes
  from docs.files f join ref.file_purposes r on r.purpose = f.purpose
  where f.id = p_file and f.state = 'reserved'
$$;
