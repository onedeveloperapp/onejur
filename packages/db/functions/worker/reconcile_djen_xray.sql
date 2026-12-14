-- lawsuits.djen_xray is due for every X-ray asked in the last hour and not read, with no job (E: the hourly net).
create or replace function worker.reconcile_djen_xray() returns int
language sql volatile security definer set search_path = ''
as $$
  select count(private.enqueue('lawsuits.djen_xray', x.id::text, x.org_id))::int
  from ops.djen_xrays x
  where x.state = 'asked' and x.asked_at > now() - interval '1 hour'
    and not exists (select 1 from ops.jobs j where j.kind = 'lawsuits.djen_xray' and j.key = x.id::text)
$$;
