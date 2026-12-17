-- The versions the server wrote to the edge's folder (parity MK-060; site.sync_disk): each site's version on disk,
-- p_served [{org_id, version}]. Answers how many it marked.
create or replace function worker.site_synced(p_served jsonb) returns int
language sql volatile security definer set search_path = ''
as $$
  with marked as (
    update site.sites s set synced_version = (x.value ->> 'version')::int, synced_at = now(), updated_at = now()
    from jsonb_array_elements(case when jsonb_typeof(p_served) = 'array' then p_served else '[]'::jsonb end) x
    where s.org_id = (x.value ->> 'org_id')::uuid and s.published_version = (x.value ->> 'version')::int
      and s.synced_version is distinct from (x.value ->> 'version')::int
    returning s.org_id
  )
  select count(*)::int from marked
$$;
