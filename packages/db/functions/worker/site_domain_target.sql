-- What OneJur reads of a firm's own domain (parity MK-061; site.domain_check): the name, where it stands, the e-mail
-- entries it had when given, the name it should point to (the site's label on the platform's domain, null until the
-- operator gives it) and whether the site is published. Null when removed or not due yet.
create or replace function worker.site_domain_target(p_domain uuid) returns jsonb
language sql stable security definer set search_path = ''
as $$
  select jsonb_build_object(
    'id', d.id, 'org_id', d.org_id, 'host', d.host, 'state', d.state, 'mx_before', d.mx_before,
    'target', case when private.site_platform_host() is not null
                   then s.subdomain || '.' || private.site_platform_host() end,
    'published', s.published_version > 0 and s.taken_down_at is null)
  from site.site_domains d join site.sites s on s.org_id = d.org_id
  where d.id = p_domain and d.removed_at is null and d.next_check_at <= now() + interval '1 minute'
$$;
