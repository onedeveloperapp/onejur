-- fin.release_received is due for every alvará received with no release nor job (E: the hourly net).
create or replace function worker.reconcile_fin_release() returns int
language sql volatile security definer set search_path = ''
as $$
  select count(private.enqueue('fin.release_received', f.id::text, f.org_id, '{}'::jsonb))::int
  from lawsuits.facts f
  where f.kind = 'alvara' and f.status <> 'corrected' and f.received_on is not null
    and not exists (select 1 from fin.releases r where r.fact_id = f.id)
    and not exists (select 1 from ops.jobs j where j.kind = 'fin.release_received' and j.key = f.id::text)
$$;
