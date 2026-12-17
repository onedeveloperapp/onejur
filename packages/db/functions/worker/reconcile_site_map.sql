-- The net of site.map_sync (E, hourly): a site asked to be built whose facts changed since its map was last drawn (an
-- area, a lawyer's yes, a vacancy, an article, the brand, the WhatsApp), or never drawn, with no job, gets one.
-- Returns how many it enqueued.
create or replace function worker.reconcile_site_map() returns int
language sql volatile security definer set search_path = ''
as $$
  select count(private.enqueue('site.map_sync', s.org_id::text, s.org_id))::int
  from site.sites s
  where s.build_asked_at is not null
    and s.map_facts is distinct from private.site_facts_hash(s.org_id)
    and not exists (select 1 from ops.jobs j where j.kind = 'site.map_sync' and j.key = s.org_id::text)
$$;
