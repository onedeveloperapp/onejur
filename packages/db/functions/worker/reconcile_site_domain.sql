-- The net of site.domain_check (I, hourly): a domain whose reading is due with no job gets one. Returns how many it
-- enqueued.
create or replace function worker.reconcile_site_domain() returns int
language sql volatile security definer set search_path = ''
as $$
  select count(private.enqueue('site.domain_check', d.id::text, d.org_id))::int
  from site.site_domains d
  where d.removed_at is null and d.next_check_at <= now()
    and not exists (select 1 from ops.jobs j where j.kind = 'site.domain_check' and j.key = d.id::text)
$$;
