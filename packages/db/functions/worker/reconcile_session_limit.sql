-- lawsuits.session_limit is due for every scheduled session with no limit counted and no failure, with no job (E: the
-- hourly net).
create or replace function worker.reconcile_session_limit() returns int
language sql volatile security definer set search_path = ''
as $$
  select count(private.enqueue('lawsuits.session_limit', s.id::text, s.org_id))::int
  from lawsuits.judgment_sessions s
  where s.status = 'scheduled' and s.limit_on is null and s.limit_failure is null
    and not exists (select 1 from ops.jobs j where j.kind = 'lawsuits.session_limit' and j.key = s.id::text)
$$;
