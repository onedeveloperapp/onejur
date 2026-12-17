-- What waits for a person in the firm's site (parity MK-058 to MK-061), one source for the commands that keep it and
-- for the hourly check: the site assembled and never published, or changed since its publication, for who publishes,
-- once the platform's domain exists (site.publicar; a site a person took down waits for them, unasked); each partner
-- and lawyer of a firm whose site was asked who has not said whether they appear, the ones who joined later too
-- (site.membro); each article written that waits for the lawyer who signs it (site.artigo); the firm's own domain whose
-- entry OneJur waits for, and the one whose e-mail entries changed since it was given, for who gave it
-- (site.dominio_entrada, site.dominio_email). Of one firm, or of every firm.
create or replace function private.site_due(p_org uuid default null)
returns table (kind text, org_id uuid, subject_type text, subject_id text, for_user uuid, detail jsonb)
language sql stable security definer set search_path = ''
as $$
  select 'site.publicar', s.org_id, 'firm', s.org_id::text, null::uuid,
         jsonb_build_object('changed', s.stage = 'published')
  from site.sites s
  where (p_org is null or s.org_id = p_org)
    and private.site_platform_host() is not null
    and s.publish_asked_version = s.published_version
    and ((s.stage = 'assembled' and s.published_version = 0)
         or (s.stage = 'published' and s.changed_at is not null))
  union all
  select 'site.membro', ms.org_id, 'person', ms.user_id::text, ms.user_id, '{}'::jsonb
  from core.memberships ms
  join site.sites s on s.org_id = ms.org_id and s.build_asked_at is not null
  left join site.site_members m on m.org_id = ms.org_id and m.user_id = ms.user_id
  where (p_org is null or ms.org_id = p_org)
    and ms.firm_function in ('socio', 'advogado')
    and m.agreed_at is null and m.withdrawn_at is null
  union all
  select 'site.artigo', a.org_id, 'site_article', a.id::text, a.author_id, jsonb_build_object('title', a.title)
  from site.site_articles a
  where (p_org is null or a.org_id = p_org) and a.state = 'waiting'
  union all
  select 'site.dominio_entrada', d.org_id, 'site_domain', d.id::text, d.created_by, jsonb_build_object('host', d.host)
  from site.site_domains d
  where (p_org is null or d.org_id = p_org) and d.removed_at is null and d.state = 'waiting' and d.created_by is not null
  union all
  select 'site.dominio_email', d.org_id, 'site_domain', d.id::text, d.created_by, jsonb_build_object('host', d.host)
  from site.site_domains d
  where (p_org is null or d.org_id = p_org) and d.removed_at is null and d.created_by is not null
    and d.mx_before is not null and d.mx_now is not null
    and (select coalesce(jsonb_agg(e order by e), '[]'::jsonb) from jsonb_array_elements_text(d.mx_before) e)
        is distinct from (select coalesce(jsonb_agg(e order by e), '[]'::jsonb) from jsonb_array_elements_text(d.mx_now) e)
$$;
