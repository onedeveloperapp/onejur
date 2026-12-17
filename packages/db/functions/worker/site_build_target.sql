-- What OneJur reads to build the version of a firm's site a person published (parity MK-060; site.build): the version,
-- the address its pages name as their own (the firm's domain once OneJur saw it live, else its label on the platform's
-- domain), the firm's facts, the pages shown with their words, and the instant read (a change after it waits for the
-- next publication). Null when nothing is owed: the version built, the site taken down, or no platform domain.
create or replace function worker.site_build_target(p_org uuid) returns jsonb
language sql stable security definer set search_path = ''
as $$
  select jsonb_build_object(
    'org_id', s.org_id,
    'version', s.publish_asked_version,
    'origin', 'https://' || coalesce((select d.host from site.site_domains d
                                      where d.org_id = s.org_id and d.removed_at is null and d.state = 'live'),
                                     s.subdomain || '.' || private.site_platform_host()),
    'facts', private.site_facts(s.org_id),
    'pages', coalesce((select jsonb_agg(jsonb_build_object('key', p.key, 'role', p.role, 'ref', p.ref,
                                                           'path', p.path, 'title', p.title,
                                                           'description', p.description, 'content', p.content))
                       from site.site_pages p
                       where p.org_id = s.org_id and p.gone_at is null and p.hidden_at is null), '[]'::jsonb),
    'read_at', now())
  from site.sites s
  where s.org_id = p_org and s.publish_asked_version > s.published_version and s.taken_down_at is null
    and private.site_platform_host() is not null
$$;
