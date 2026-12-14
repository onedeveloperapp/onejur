-- Every built package is read again by the rule of what holds it once an hour, so what it says never stays behind its
-- facts (E: the hourly net; docs/PLANO.md 4.8, the checker that computes again what stayed behind the mark).
create or replace function worker.reconcile_package_check() returns int
language sql volatile security definer set search_path = ''
as $$
  select count(private.enqueue('filing.package_check', k.id::text, k.org_id))::int
  from filing.packages k
  where k.status = 'built'
    and not exists (select 1 from ops.jobs j where j.kind = 'filing.package_check' and j.key = k.id::text)
$$;
