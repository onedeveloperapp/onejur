-- filing.build_package is due for every package being built with no job (E: the hourly net).
create or replace function worker.reconcile_package() returns int
language sql volatile security definer set search_path = ''
as $$
  select count(private.enqueue('filing.build_package', k.id::text, k.org_id))::int
  from filing.packages k
  where k.status = 'building'
    and not exists (select 1 from ops.jobs j where j.kind = 'filing.build_package' and j.key = k.id::text)
$$;
