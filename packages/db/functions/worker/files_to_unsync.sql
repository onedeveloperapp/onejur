-- The copies outside whose file left the firm (taken back, rejected, erased, or its firm deleted): an erasure reaches
-- the copy (parity OP-034). A page at a time.
create or replace function worker.files_to_unsync(p_limit int)
returns table (file_id uuid, object_key text)
language sql stable security definer set search_path = ''
as $$
  select s.file_id, s.object_key
  from ops.file_sync s
  where s.removed_at is null
    and not exists (select 1 from docs.files f where f.id = s.file_id and f.state = 'stored')
  order by s.copied_at, s.file_id
  limit greatest(coalesce(p_limit, 100), 1)
$$;
