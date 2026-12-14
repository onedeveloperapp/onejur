-- The packages that wait for a person (parity TB-072, TB-083): one that could not be built, a file the system will not
-- take, or nobody to sign.
create or replace function private.attention_package_problem() returns setof ops.attention_due
language sql stable security definer set search_path = ''
as $$
  select k.org_id, 'package', k.id::text, k.case_id, null::uuid, null::timestamptz, null::timestamptz,
         null::timestamptz, jsonb_build_object('failure', k.failure), null::core.firm_function[]
  from filing.packages k
  where k.status = 'failed' or (k.status = 'built' and k.holds && array['package_problem', 'no_signer']::text[])
$$;
