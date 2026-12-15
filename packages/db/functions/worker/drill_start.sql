-- The monthly drill begins (ops.restore_drill; docs/PLANO.md 4.8): its row, running, with the latest dump still kept
-- outside (its object, size, sha256, when it was made, the tables it holds and their estimates). With no dump to
-- restore, the drill fails at once and the operators are told (alert drill_failed). Answers {drill, dump}.
create or replace function worker.drill_start(p_job bigint) returns jsonb
language plpgsql volatile security definer set search_path = ''
as $$
declare
  r ops.backup_runs;
  v_drill bigint;
begin
  select * into r from ops.backup_runs x
  where x.kind = 'dump' and x.state = 'done' and x.removed_at is null
  order by x.started_at desc, x.id desc limit 1;
  if not found then
    insert into ops.restore_drills (job_id, state, finished_at, report_code)
    values (p_job, 'failed', now(), 'no_dump') returning id into v_drill;
    perform private.alert_count('drill_failed', 'ops.restore_drill', 'no_dump');
    return jsonb_build_object('drill', v_drill, 'dump', null);
  end if;
  insert into ops.restore_drills (run_id, job_id, dump_at, tables_expected)
  values (r.id, p_job, r.started_at, r.tables) returning id into v_drill;
  return jsonb_build_object('drill', v_drill, 'dump', jsonb_build_object(
    'run', r.id, 'object_key', r.object_key, 'place', r.place, 'bytes', r.bytes, 'sha256', r.sha256,
    'at', r.started_at, 'tables', r.tables, 'census', coalesce(r.census, '{}'::jsonb)));
end
$$;
