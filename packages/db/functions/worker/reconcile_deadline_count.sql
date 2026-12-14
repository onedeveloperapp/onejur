-- lawsuits.deadline_count is due for every deadline still being counted with no job (E: the hourly net).
create or replace function worker.reconcile_deadline_count() returns int
language sql volatile security definer set search_path = ''
as $$
  select count(private.enqueue('lawsuits.deadline_count', d.id::text, d.org_id))::int
  from lawsuits.deadlines d
  where d.status = 'counting'
    and not exists (select 1 from ops.jobs j where j.kind = 'lawsuits.deadline_count' and j.key = d.id::text)
$$;
