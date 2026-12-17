-- Publishes the firm's site, or the changes since its last publication (parity MK-060), at aal2, by who publishes:
-- every page OneJur writes written, nothing the OAB's rule still finds in a page shown, and the platform's domain given
-- by the operator (D11). The worker builds the files of the new version (site.build) and the server writes them to
-- the edge's folder. Returns the version asked.
create or replace function api.site_publish() returns int
language plpgsql volatile security definer set search_path = ''
as $$
declare
  firm uuid := private.site_publisher();
  s site.sites;
begin
  select * into s from site.sites x where x.org_id = firm for update;
  if not found or s.build_asked_at is null then
    raise exception 'site_not_built' using errcode = '22023';
  end if;
  if private.site_platform_host() is null then
    raise exception 'no_platform_domain' using errcode = '22023';
  end if;
  if not exists (select 1 from site.site_pages p
                 where p.org_id = firm and p.gone_at is null and p.hidden_at is null and p.role <> 'privacidade')
     or exists (select 1 from site.site_pages p
                where p.org_id = firm and p.gone_at is null and p.hidden_at is null and p.role <> 'privacidade'
                  and p.content is null) then
    raise exception 'not_ready' using errcode = '22023';
  end if;
  if exists (select 1 from site.site_pages p
             where p.org_id = firm and p.gone_at is null and p.hidden_at is null and jsonb_array_length(p.findings) > 0) then
    raise exception 'findings' using errcode = '22023';
  end if;
  -- A publication already on its way is the one asked; one a person took down meanwhile is asked again.
  if s.publish_asked_version > s.published_version and s.taken_down_at is null then
    return s.publish_asked_version;
  end if;
  update site.sites
  set publish_asked_version = published_version + 1, publish_asked_by = auth.uid(), changed_at = null,
      taken_down_at = null, taken_down_by = null, updated_at = now()
  where org_id = firm
  returning * into s;
  perform private.enqueue('site.build', firm::text, firm);
  perform private.record_audit('site.published', firm, 'site', firm::text,
    jsonb_build_object('version', s.publish_asked_version, 'subdomain', s.subdomain));
  perform private.site_stage_sync(firm);
  perform private.site_attention(firm);
  return s.publish_asked_version;
end
$$;
