-- fin.split_release is due for every release not split yet that has no job (E: the hourly net).
create or replace function worker.reconcile_fin_split() returns int
language sql volatile security definer set search_path = ''
as $$
  select count(private.enqueue('fin.split_release', r.id::text, r.org_id, '{}'::jsonb))::int
  from fin.releases r
  where r.status = 'pending'
    and not exists (select 1 from ops.jobs j where j.kind = 'fin.split_release' and j.key = r.id::text)
$$;
