-- What the server with the edge's folder serves (parity MK-060; site.sync_disk): each published site not taken down,
-- its version, the file of that version's ZIP and the names it answers for (its label on the platform's domain, and
-- the firm's own domain once it points to it). Empty while the platform's domain is not given (D11).
create or replace function worker.site_sync_list() returns jsonb
language sql stable security definer set search_path = ''
as $$
  select coalesce(jsonb_agg(jsonb_build_object(
           'org_id', s.org_id, 'version', s.published_version, 'file_id', f.id, 'path', f.path,
           'hosts', jsonb_build_array(s.subdomain || '.' || private.site_platform_host())
                    || coalesce((select jsonb_agg(d.host) from site.site_domains d
                                 where d.org_id = s.org_id and d.removed_at is null
                                   and d.state in ('pointing', 'live')), '[]'::jsonb))
         order by s.org_id), '[]'::jsonb)
  from site.sites s
  join site.site_builds b on b.org_id = s.org_id and b.version = s.published_version
  join docs.files f on f.id = b.file_id and f.org_id = b.org_id and f.state = 'stored'
  where s.published_version > 0 and s.taken_down_at is null and private.site_platform_host() is not null
$$;
