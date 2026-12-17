-- The version of a firm's site built (parity MK-060; site.build), kept in the transaction that ends the job with its
-- file's measure: the manifest of its files, the version published (by who asked it), a change made before the read
-- forgotten, the approved articles marked with the version they went live in, the versions past the last two removed
-- with their files, and the server told to write it (site.sync_disk). On OneJur's ledger. Answers what it did.
create or replace function worker.site_built(p_org uuid, p_version int, p_file uuid, p_origin text, p_files jsonb,
                                             p_bytes bigint, p_read_at timestamptz) returns text
language plpgsql volatile security definer set search_path = ''
as $$
declare
  s site.sites;
  v_kept int := coalesce((select (x.value ->> 'builds_kept')::int from ref.settings x where x.key = 'site_work'), 2);
  b record;
begin
  select * into s from site.sites x where x.org_id = p_org for update;
  if not found or s.publish_asked_version <> p_version or s.published_version >= p_version
     or s.taken_down_at is not null then
    return 'stale';
  end if;
  if not exists (select 1 from docs.files f where f.id = p_file and f.org_id = p_org and f.purpose = 'site_build'
                 and f.state = 'stored') then
    raise exception 'result_invalid' using errcode = '22023';
  end if;
  insert into site.site_builds (org_id, version, origin, file_id, files, file_count, bytes)
  values (p_org, p_version, p_origin, p_file, p_files, jsonb_array_length(p_files), p_bytes);
  update site.sites
  set published_version = p_version, published_at = now(), published_by = publish_asked_by,
      changed_at = case when changed_at <= p_read_at then null else changed_at end, updated_at = now()
  where org_id = p_org;
  update site.site_articles set published_version = p_version, updated_at = now()
  where org_id = p_org and state = 'approved' and published_version is null;
  for b in
    select x.id, x.file_id from site.site_builds x where x.org_id = p_org
    order by x.version desc offset greatest(v_kept, 1)
  loop
    delete from site.site_builds where id = b.id;
    perform private.file_forget(b.file_id);
  end loop;
  perform private.record_work('site.built', p_org, null, 'site', p_org::text);
  perform private.enqueue('site.sync_disk', 'disk', null);
  perform private.site_stage_sync(p_org);
  perform private.site_attention(p_org);
  return 'published';
end
$$;
