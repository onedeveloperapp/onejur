-- What OneJur reads to keep the map of a firm's site (parity MK-056; site.map_sync): the firm's facts and the pages it
-- has, each with its title and description and whose they are, and the facts' fingerprint. Null for a site never asked to be built.
create or replace function worker.site_map_target(p_org uuid) returns jsonb
language sql stable security definer set search_path = ''
as $$
  select jsonb_build_object(
    'org_id', s.org_id,
    'facts', private.site_facts(s.org_id),
    'facts_hash', private.site_facts_hash(s.org_id),
    'pages', coalesce((select jsonb_agg(jsonb_build_object('key', p.key, 'role', p.role, 'ref', p.ref,
                                                           'path', p.path, 'title', p.title,
                                                           'description', p.description, 'head_by', p.head_by,
                                                           'gone', p.gone_at is not null))
                       from site.site_pages p where p.org_id = s.org_id), '[]'::jsonb))
  from site.sites s
  where s.org_id = p_org and s.build_asked_at is not null
$$;
