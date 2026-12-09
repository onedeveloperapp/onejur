-- The net for orphan bytes (parity CA-056): an object of the firms' bucket, in the shape of a firm's file, that no row
-- names is removed. Only objects older than an hour, so bytes written before the row that will name them (a file the
-- worker issues and records when its job ends) are never taken; and at most 1,000 an hour. The removal asks the
-- database again before it deletes (worker.storage_removable). Keyed by bucket and path, with no firm: the firm may be
-- gone, which is how most orphans are made.
create or replace function worker.reconcile_storage_remove() returns int
language sql volatile security definer set search_path = ''
as $$
  select count(private.enqueue('ops.storage_remove', o.bucket_id || ':' || o.name, null,
    jsonb_build_object('bucket', o.bucket_id, 'path', o.name)))::int
  from (
    select x.bucket_id, x.name
    from storage.objects x
    where x.bucket_id = 'firm-files'
      and x.name ~ '^org/[0-9a-f-]{36}/[a-z][a-z0-9_]{1,39}/[0-9a-f-]{36}$'
      and x.created_at < now() - interval '1 hour'
      and not exists (select 1 from docs.files f where f.bucket = x.bucket_id and f.path = x.name)
      and not exists (select 1 from ops.jobs j where j.kind = 'ops.storage_remove' and j.key = x.bucket_id || ':' || x.name)
    limit 1000
  ) o
$$;
