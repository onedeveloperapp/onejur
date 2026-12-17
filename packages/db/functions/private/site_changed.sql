-- A change to a site already published (a page, a member, an article): it waits for who publishes to publish it
-- (parity MK-060), told on the screen and in their line.
create or replace function private.site_changed(p_org uuid) returns void
language sql volatile security definer set search_path = ''
as $$
  update site.sites set changed_at = coalesce(changed_at, now()), updated_at = now()
  where org_id = p_org and published_version > 0
$$;
