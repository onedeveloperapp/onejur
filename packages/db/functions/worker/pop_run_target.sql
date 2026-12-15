-- What work.pop_apply reads to date a pending run's tasks (parity TR-035, TR-061, TR-063): the POP's steps, the event's
-- day (the case opened, the admission, the exit), the floor of today in Brasília (no task falls in the past), and the
-- place and calendar of the case's lawsuit (none for the team's). Null for a run no longer pending.
create or replace function worker.pop_run_target(p_run uuid) returns jsonb
language sql stable security definer set search_path = ''
as $$
  select jsonb_build_object(
    'org_id', r.org_id, 'trigger', r.trigger, 'case_id', r.case_id,
    'pop_ok', p.id is not null and p.archived_at is null,
    'steps', coalesce(p.steps, '[]'::jsonb),
    'starts_on', r.starts_on::text, 'ends_on', r.ends_on::text, 'today', private.brasilia_today()::text
  ) || private.pop_place(r.case_id, null, r.starts_on, r.ends_on)
  from work.pop_runs r
  left join work.pops p on p.id = r.pop_id
  where r.id = p_run and r.status = 'pending'
$$;
