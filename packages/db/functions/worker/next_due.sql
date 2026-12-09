-- When the worker should wake if no NOTIFY comes first: the earliest queued job or schedule of its kinds, or the end
-- of a lease. Kinds the process does not know never wake it.
create or replace function worker.next_due(p_kinds text[]) returns timestamptz
language sql stable security definer set search_path = ''
as $$
  select least(
    (select min(j.run_at) from ops.jobs j where j.state = 'queued' and j.kind = any (p_kinds)),
    (select min(s.next_run) from ops.schedules s where s.enabled and s.kind = any (p_kinds)),
    (select min(j.locked_until) from ops.jobs j where j.state = 'running')
  )
$$;
