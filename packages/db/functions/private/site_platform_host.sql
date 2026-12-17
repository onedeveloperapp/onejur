-- The platform's domain for the firms' sites (ref.settings site_domain; D11, the owner's), or null while the operator
-- has not given it: nothing is published then, and the Site offers the preview alone.
create or replace function private.site_platform_host() returns text
language sql stable security definer set search_path = ''
as $$
  select nullif(lower(btrim(s.value ->> 'host')), '') from ref.settings s where s.key = 'site_domain'
$$;
