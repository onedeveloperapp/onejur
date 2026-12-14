-- The packages ready with nothing holding them, waiting for the lawsuit's lawyers to file (parity TB-082): for the
-- first of them.
create or replace function private.attention_package_ready() returns setof ops.attention_due
language sql stable security definer set search_path = ''
as $$
  select k.org_id, 'package', k.id::text, k.case_id,
         (select w.user_id from lawsuits.lawyers w where w.lawsuit_id = k.lawsuit_id order by w.position limit 1),
         null::timestamptz, null::timestamptz, null::timestamptz, '{}'::jsonb, null::core.firm_function[]
  from filing.packages k
  join lawsuits.lawsuits l on l.id = k.lawsuit_id
  where k.status = 'built' and cardinality(k.holds) = 0 and k.hold_rule is not null and l.status = 'planned'
$$;
