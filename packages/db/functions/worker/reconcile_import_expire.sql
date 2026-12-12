-- ops.import_expire is due for every batch never written whose days ended with no job for it (I: one probe of
-- import_batches_expires).
create or replace function worker.reconcile_import_expire() returns int
language sql volatile security definer set search_path = ''
as $$
  select count(private.enqueue('ops.import_expire', b.id::text, b.org_id, '{}'::jsonb, b.expires_at))::int
  from ops.import_batches b
  where b.state = 'received' and b.expires_at <= now()
    and not exists (select 1 from ops.jobs j where j.kind = 'ops.import_expire' and j.key = b.id::text)
$$;
