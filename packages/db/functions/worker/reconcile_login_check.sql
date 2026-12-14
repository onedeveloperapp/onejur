-- filing.login_check is due for every court login in force never checked since it was sealed, with no job (E: the
-- hourly net).
create or replace function worker.reconcile_login_check() returns int
language sql volatile security definer set search_path = ''
as $$
  select count(private.enqueue('filing.login_check', c.id::text, c.org_id))::int
  from core.connections c
  where c.custody = 'court_login' and c.status in ('connected', 'error')
    and worker.login_check_target(c.id) is not null
    and not exists (select 1 from ops.jobs j where j.kind = 'filing.login_check' and j.key = c.id::text)
$$;
