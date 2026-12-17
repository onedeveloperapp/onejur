-- The reading of a site a firm waits for (parity MK-055; site.diagnose): its id, the address and whose site it is.
-- Null when none waits.
create or replace function worker.site_diagnose_target(p_org uuid) returns jsonb
language sql stable security definer set search_path = ''
as $$
  select jsonb_build_object('id', d.id, 'org_id', d.org_id, 'url', d.url, 'of', d.of_site)
  from site.site_diagnoses d
  where d.org_id = p_org and d.state = 'waiting'
$$;
