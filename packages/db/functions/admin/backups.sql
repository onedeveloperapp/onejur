-- The copies in the operator's console (/admin/copias; parity OP-033, OP-034, OP-A12, operador-plataforma 1.I): the
-- last 30 runs of each kind (the nightly dump and the sync of the files), the last 12 drills with what they measured,
-- whether a copy waits in the queue or runs now, whether the copies' process is up (its beat) and how many nights the
-- bucket outside keeps. Sizes, hashes, codes and counts; never a person's data. For the operator at aal2 alone.
create or replace function admin.backups() returns jsonb
language plpgsql stable security definer set search_path = ''
as $$
begin
  if not private.operator_ok() then
    raise exception 'not_operator' using errcode = '42501';
  end if;
  return jsonb_build_object(
    'keep_nights', coalesce((private.knobs() ->> 'backup_keep_nights')::int, 30),
    'process_at', (select b.at from ops.worker_beats b where b.process = 'copias'),
    'schedules', coalesce((
      select jsonb_agg(jsonb_build_object('kind', s.kind, 'enabled', s.enabled, 'next_run', s.next_run) order by s.kind)
      from ops.schedules s where s.kind in ('ops.dump', 'ops.files_sync', 'ops.restore_drill')), '[]'::jsonb),
    'queued', coalesce((
      select jsonb_agg(jsonb_build_object('kind', j.kind, 'state', j.state, 'since', j.created_at, 'run_at', j.run_at)
                       order by j.id)
      from ops.jobs j
      where j.kind in ('ops.dump', 'ops.files_sync', 'ops.restore_drill') and j.state in ('queued', 'running')), '[]'::jsonb),
    'dumps', coalesce((
      select jsonb_agg(jsonb_build_object(
               'id', r.id, 'state', r.state, 'started_at', r.started_at, 'finished_at', r.finished_at,
               'bytes', r.bytes, 'sha256', r.sha256, 'tables', r.tables, 'code', r.error_code,
               'removed_at', r.removed_at, 'asked', r.asked_by is not null) order by r.started_at desc, r.id desc)
      from (select * from ops.backup_runs x where x.kind = 'dump' order by x.started_at desc, x.id desc limit 30) r),
      '[]'::jsonb),
    'files', coalesce((
      select jsonb_agg(jsonb_build_object(
               'id', r.id, 'state', r.state, 'started_at', r.started_at, 'finished_at', r.finished_at,
               'bytes', r.bytes, 'code', r.error_code, 'counts', r.counts) order by r.started_at desc, r.id desc)
      from (select * from ops.backup_runs x where x.kind = 'files' order by x.started_at desc, x.id desc limit 30) r),
      '[]'::jsonb),
    'kept_files', (select count(*)::int from ops.file_sync s where s.removed_at is null),
    'drills', coalesce((
      select jsonb_agg(jsonb_build_object(
               'id', d.id, 'state', d.state, 'started_at', d.started_at, 'finished_at', d.finished_at,
               'dump_at', d.dump_at, 'storage', d.storage, 'tables_expected', d.tables_expected,
               'tables_restored', d.tables_restored, 'restore_errors', d.restore_errors, 'isolation', d.isolation,
               'erasures_replayed', d.erasures_replayed, 'report', d.report_code) order by d.started_at desc, d.id desc)
      from (select * from ops.restore_drills x order by x.started_at desc, x.id desc limit 12) d), '[]'::jsonb),
    'erasures_waiting', (select count(*)::int from ops.erasure_lines l where l.logged_at is null));
end
$$;
