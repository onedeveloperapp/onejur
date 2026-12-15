-- work.pop_apply is due for every run still pending with no job (E: the hourly net).
create or replace function worker.reconcile_pop_apply() returns int
language sql volatile security definer set search_path = ''
as $$
  select count(private.enqueue('work.pop_apply', r.id::text, r.org_id, '{}'::jsonb))::int
  from work.pop_runs r
  where r.status = 'pending'
    and not exists (select 1 from ops.jobs j where j.kind = 'work.pop_apply' and j.key = r.id::text)
$$;
