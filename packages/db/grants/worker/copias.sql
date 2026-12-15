-- The copies' process (lane copias, apps/web/worker/copias.ts) records its runs, the files it keeps outside, the
-- erasures it appends there and the monthly drill through these alone, in the worker's role.
grant execute on function
  worker.copias_started(),
  worker.erasure_line(bigint),
  worker.erasure_logged(bigint, text),
  worker.backup_run_start(text, bigint),
  worker.backup_run_end(bigint, text, jsonb, boolean),
  worker.backup_keep(),
  worker.backups_removed(bigint[]),
  worker.files_to_sync(uuid, int),
  worker.files_to_unsync(int),
  worker.file_synced(uuid, text, text, text, bigint, bigint),
  worker.file_unsynced(uuid),
  worker.drill_start(bigint),
  worker.drill_end(bigint, text, jsonb)
to app_worker;
-- The project's metrics read by the copies' process (ops.metrics_read).
grant execute on function worker.metrics_saved(jsonb) to app_worker;
