-- Whether the edge may ask a certificate for a name (parity MK-061: Caddy's on-demand TLS asks /api/public/site/ask):
-- a published site's label on the platform's domain, or a firm's own domain OneJur saw pointing at its site, never a
-- site taken down. For the server alone; answers nothing of whose it is.
create or replace function api.site_host_allowed(p_host text) returns boolean
language sql stable security definer set search_path = ''
as $$
  with h as (select lower(rtrim(btrim(coalesce(p_host, '')), '.')) as host, private.site_platform_host() as platform)
  select coalesce((
    select exists (
      select 1 from site.sites s
      where s.published_version > 0 and s.taken_down_at is null
        and h.platform is not null and h.host = s.subdomain || '.' || h.platform)
    or exists (
      select 1 from site.site_domains d join site.sites s on s.org_id = d.org_id
      where d.removed_at is null and d.state in ('pointing', 'live') and d.host = h.host
        and s.published_version > 0 and s.taken_down_at is null)
    from h where char_length(h.host) between 4 and 200), false)
$$;
