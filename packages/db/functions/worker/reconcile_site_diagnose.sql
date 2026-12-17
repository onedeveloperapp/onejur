-- The net of site.diagnose (E, hourly): a reading waiting with no job gets one. Returns how many it enqueued.
create or replace function worker.reconcile_site_diagnose() returns int
language sql volatile security definer set search_path = ''
as $$
  select count(private.enqueue('site.diagnose', d.org_id::text, d.org_id))::int
  from site.site_diagnoses d
  where d.state = 'waiting'
    and not exists (select 1 from ops.jobs j where j.kind = 'site.diagnose' and j.key = d.org_id::text)
$$;
