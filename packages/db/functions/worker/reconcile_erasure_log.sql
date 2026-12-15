-- The hourly net of ops.erasure_log: a line not yet outside, with no job, gets one again, once a copies' process exists
-- in the environment (before that, worker.copias_started queues them). Answers how many it enqueued.
create or replace function worker.reconcile_erasure_log() returns int
language plpgsql volatile security definer set search_path = ''
as $$
declare
  v int;
begin
  if not exists (select 1 from ops.worker_beats b where b.process = 'copias') then
    return 0;
  end if;
  select count(*)::int into v
  from (
    select private.enqueue('ops.erasure_log', l.id::text, null, '{}'::jsonb)
    from ops.erasure_lines l
    where l.logged_at is null
      and not exists (select 1 from ops.jobs j where j.kind = 'ops.erasure_log' and j.key = l.id::text)
  ) q;
  return v;
end
$$;
