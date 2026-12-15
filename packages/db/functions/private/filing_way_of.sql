-- The way a lawyer files in a court's system now (parity TB-087): their own choice there, within the ways the firm
-- allows and those the court's screen offers (OneJur's browser never where the login asks the certificate, nothing
-- automatic before the court's rules were read); by hand otherwise. A test case never goes to a real court's screen: it
-- goes to the test court, whatever the choice. Where the court opened its channel for machines and the firm gave its
-- MNI credential (D53), OneJur files there, the batch still the one the lawyer approved.
create or replace function private.filing_way_of(p_user uuid, p_org uuid, p_key text) returns text
language sql stable security definer set search_path = ''
as $$
  select case
    when exists (select 1 from core.firm_entitlements e where e.org_id = p_org and e.test_since is not null)
      then 'test_court'
    when private.mni_connection_of(p_org, p_key) is not null
      then 'mni'
    else coalesce((
      select w.way from filing.lawyer_ways w
      where w.user_id = p_user and w.org_id = p_org and w.system_key = p_key
        and w.way = any (coalesce((select f.ways from filing.firm_settings f where f.org_id = p_org),
                                  array['browser', 'extension', 'hand']))
        and (w.way = 'hand' or exists (select 1 from ref.screen_systems s
                                       where private.filing_system_key(s.court, s.system) = p_key
                                         and w.way = any (s.ways)))), 'hand') end
$$;
