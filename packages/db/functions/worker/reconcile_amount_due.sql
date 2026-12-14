-- lawsuits.amount_due is due once a day for every lawsuit whose judgment became final, with no job (E: the hourly net,
-- which also keeps each amount current to the day).
create or replace function worker.reconcile_amount_due() returns int
language sql volatile security definer set search_path = ''
as $$
  select count(private.enqueue('lawsuits.amount_due', l.id::text, l.org_id))::int
  from lawsuits.lawsuits l
  left join lawsuits.amounts a on a.lawsuit_id = l.id
  where exists (select 1 from lawsuits.facts x where x.lawsuit_id = l.id and x.kind = 'transito' and x.status = 'kept')
    and (a.lawsuit_id is null or a.computed_at < date_trunc('day', now()))
    and not exists (select 1 from ops.jobs j where j.kind = 'lawsuits.amount_due' and j.key = l.id::text)
$$;
