-- The copies' process says it started (apps/web/worker/copias.ts): the schedules of its kinds, off until a copies'
-- service exists in the environment (migration 0121), are turned on, and the erasures that waited for it are queued to
-- be appended outside (ops.erasure_log). Run by the process at every start; answers what it turned on and queued.
create or replace function worker.copias_started() returns jsonb
language plpgsql volatile security definer set search_path = ''
as $$
declare
  v_on int;
  v_queued int;
begin
  update ops.schedules s set enabled = true
  where s.kind in ('ops.dump', 'ops.files_sync', 'ops.restore_drill', 'ops.metrics_read') and not s.enabled;
  get diagnostics v_on = row_count;
  select count(*)::int into v_queued
  from (
    select private.enqueue('ops.erasure_log', l.id::text, null, '{}'::jsonb)
    from ops.erasure_lines l
    where l.logged_at is null
      and not exists (select 1 from ops.jobs j where j.kind = 'ops.erasure_log' and j.key = l.id::text)
  ) q;
  return jsonb_build_object('schedules', v_on, 'erasures', v_queued);
end
$$;
