-- A lawyer of a lawsuit whose package is ready in a court's system where they never said how they file (parity
-- TB-095): asked in place, once per lawsuit's system and lawyer. A test firm never asks: its cases go to the test court.
create or replace function private.attention_way_to_choose() returns setof ops.attention_due
language sql stable security definer set search_path = ''
as $$
  select distinct on (k.org_id, w.user_id, l.court, k.system)
         k.org_id, 'system', w.user_id::text || ':' || private.filing_system_key(l.court, k.system), k.case_id, w.user_id,
         null::timestamptz, null::timestamptz, null::timestamptz,
         jsonb_build_object('court', l.court, 'system', k.system), null::core.firm_function[]
  from filing.packages k
  join lawsuits.lawsuits l on l.id = k.lawsuit_id and l.status = 'planned'
  join lawsuits.lawyers w on w.lawsuit_id = l.id
  where k.status = 'built' and cardinality(k.holds) = 0 and k.hold_rule is not null and k.system is not null
    and not exists (select 1 from core.firm_entitlements e where e.org_id = k.org_id and e.test_since is not null)
    and not exists (select 1 from filing.lawyer_ways x where x.user_id = w.user_id and x.org_id = k.org_id
                    and x.system_key = private.filing_system_key(l.court, k.system))
$$;
