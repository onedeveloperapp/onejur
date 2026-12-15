-- The record of the copies past its term (class registro_das_copias): the runs whose object already left the bucket
-- (or that made none), the drills, and the files whose copy was removed. Answers how many rows left.
create or replace function worker.erase_backup_records(p_before timestamptz) returns int
language plpgsql volatile security definer set search_path = ''
as $$
declare
  v_files int;
  v_drills int;
  v_runs int;
begin
  delete from ops.file_sync s where s.removed_at is not null and s.removed_at < p_before;
  get diagnostics v_files = row_count;
  delete from ops.restore_drills d where d.started_at < p_before and d.state <> 'running';
  get diagnostics v_drills = row_count;
  delete from ops.backup_runs r
  where r.started_at < p_before and r.state <> 'running'
    and (r.kind <> 'dump' or r.state = 'failed' or r.removed_at is not null);
  get diagnostics v_runs = row_count;
  return v_files + v_drills + v_runs;
end
$$;
