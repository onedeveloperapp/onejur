-- The nightly copy of the firms' files outside the vendor (ops.files_sync; parity OP-034, PL-019): the kept files whose
-- copy is not there yet, a page at a time after the last one a run saw (by id, so a file the run had to leave is not
-- asked again in the same run). Paths and sizes, never a file's name.
create or replace function worker.files_to_sync(p_after uuid, p_limit int)
returns table (file_id uuid, bucket text, path text, bytes bigint, mime text)
language sql stable security definer set search_path = ''
as $$
  select f.id, f.bucket, f.path, f.bytes, f.mime
  from docs.files f
  where f.state = 'stored' and (p_after is null or f.id > p_after)
    and not exists (select 1 from ops.file_sync s where s.file_id = f.id)
  order by f.id
  limit greatest(coalesce(p_limit, 100), 1)
$$;
