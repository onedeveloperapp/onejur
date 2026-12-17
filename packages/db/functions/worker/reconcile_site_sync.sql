-- The net of site.sync_disk (E, hourly): a version published and not on disk, with no job, gets the one job of the
-- disk (a site taken down enqueues it in its command). Returns how many it enqueued.
create or replace function worker.reconcile_site_sync() returns int
language sql volatile security definer set search_path = ''
as $$
  select count(private.enqueue('site.sync_disk', 'disk', null))::int
  where exists (select 1 from site.sites s
                where s.synced_version < s.published_version and s.taken_down_at is null)
    and not exists (select 1 from ops.jobs j where j.kind = 'site.sync_disk' and j.key = 'disk')
$$;
