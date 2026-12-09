-- docs.expire_reservation is due for every reservation whose time ended with no job for it (I: one probe of
-- files_reserved).
create or replace function worker.reconcile_expire_reservation() returns int
language sql volatile security definer set search_path = ''
as $$
  select count(private.enqueue('docs.expire_reservation', f.id::text, f.org_id, '{}'::jsonb, f.reserved_until))::int
  from docs.files f
  where f.state = 'reserved' and f.reserved_until <= now()
    and not exists (select 1 from ops.jobs j where j.kind = 'docs.expire_reservation' and j.key = f.id::text)
$$;
