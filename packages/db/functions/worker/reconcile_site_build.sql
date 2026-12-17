-- The net of site.build (E, hourly): a publication asked and not built, with no job, gets one. Returns how many it
-- enqueued.
create or replace function worker.reconcile_site_build() returns int
language sql volatile security definer set search_path = ''
as $$
  select count(private.enqueue('site.build', s.org_id::text, s.org_id))::int
  from site.sites s
  where s.publish_asked_version > s.published_version and s.taken_down_at is null
    and private.site_platform_host() is not null
    and not exists (select 1 from ops.jobs j where j.kind = 'site.build' and j.key = s.org_id::text)
$$;
