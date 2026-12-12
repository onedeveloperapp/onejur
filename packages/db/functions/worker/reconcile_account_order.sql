-- cases.account_order is due for every order being written with no job for it (E: the hourly net).
create or replace function worker.reconcile_account_order() returns int
language sql volatile security definer set search_path = ''
as $$
  select count(private.enqueue('cases.account_order', o.case_id::text, o.org_id, '{}'::jsonb, now()))::int
  from cases.account_order o
  where o.state = 'ordering'
    and not exists (select 1 from ops.jobs j where j.kind = 'cases.account_order' and j.key = o.case_id::text)
$$;
