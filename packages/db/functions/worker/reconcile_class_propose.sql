-- lawsuits.class_propose is due for every planned lawsuit of an area with no class, with no job (E: the hourly net).
create or replace function worker.reconcile_class_propose() returns int
language sql volatile security definer set search_path = ''
as $$
  select count(private.enqueue('lawsuits.class_propose', l.id::text, l.org_id))::int
  from lawsuits.lawsuits l join cases.cases c on c.id = l.case_id
  where l.status = 'planned' and c.area_id is not null and l.class_name is null and l.class_confirmed_at is null
    and not exists (select 1 from ops.jobs j where j.kind = 'lawsuits.class_propose' and j.key = l.id::text)
$$;
