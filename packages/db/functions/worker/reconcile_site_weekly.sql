-- The net of site.weekly (I, hourly): a site whose week is due with no job gets one. Returns how many it enqueued.
create or replace function worker.reconcile_site_weekly() returns int
language sql volatile security definer set search_path = ''
as $$
  select count(private.enqueue('site.weekly', s.org_id::text, s.org_id))::int
  from site.sites s
  where s.week_at <= now()
    and not exists (select 1 from ops.jobs j where j.kind = 'site.weekly' and j.key = s.org_id::text)
$$;
