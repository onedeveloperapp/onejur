-- The fingerprint of what a firm's site shows of the firm (parity MK-056, MK-060): its facts, but where the site lives
-- and its versions. A change to it draws the map again and waits for who publishes.
create or replace function private.site_facts_hash(p_org uuid) returns text
language sql stable security definer set search_path = ''
as $$
  select md5((private.site_facts(p_org) - 'site')::text)
$$;
