-- The test firm a test court's link opens (parity TB-105): only a live link of purpose test_court, of a firm still
-- marked as a test firm. Null otherwise.
create or replace function test.court_firm(p_token text) returns uuid
language sql stable security definer set search_path = ''
as $$
  select l.org_id from private.access_link_resolve(p_token) l
  where l.purpose = 'test_court'
    and exists (select 1 from core.firm_entitlements e where e.org_id = l.org_id and e.test_since is not null)
$$;
