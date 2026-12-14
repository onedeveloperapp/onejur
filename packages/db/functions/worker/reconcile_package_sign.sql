-- filing.sign_package is due for every built package with files to sign and a lawyer who can sign now, with no job
-- (E: the hourly net).
create or replace function worker.reconcile_package_sign() returns int
language sql volatile security definer set search_path = ''
as $$
  select count(private.enqueue('filing.sign_package', k.id::text, k.org_id))::int
  from filing.packages k
  where k.status = 'built' and private.package_needs_signing(k.id)
    and worker.package_sign_target(k.id) is not null
    and not exists (select 1 from ops.jobs j where j.kind = 'filing.sign_package' and j.key = k.id::text)
$$;
