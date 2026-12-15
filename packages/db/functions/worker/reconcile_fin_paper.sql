-- fin.issue_client_paper is due for every client's paper asked and not issued that has no job (E: the hourly net).
create or replace function worker.reconcile_fin_paper() returns int
language sql volatile security definer set search_path = ''
as $$
  select count(private.enqueue('fin.issue_client_paper', x.id::text, x.org_id, '{}'::jsonb))::int
  from fin.client_papers x
  where x.status = 'owed' and x.requested_at is not null
    and not exists (select 1 from ops.jobs j where j.kind = 'fin.issue_client_paper' and j.key = x.id::text)
$$;
