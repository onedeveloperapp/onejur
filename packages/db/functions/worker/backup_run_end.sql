-- A copy ends: done with what it made (a dump's object, its size, sha256 and place, the tables it holds and the catalog's
-- estimate of each; a sync's counts), or failed with its code. A failure the job will not try again is told to the
-- operators (alert backup_failed, keyed by the kind of work, ref.settings alert_backup_failed). Never a person's data.
create or replace function worker.backup_run_end(p_run bigint, p_code text, p_facts jsonb, p_alert boolean default false)
returns void
language plpgsql volatile security definer set search_path = ''
as $$
declare
  v_kind text;
  f jsonb := coalesce(p_facts, '{}'::jsonb);
begin
  update ops.backup_runs r
  set state = case when p_code is null then 'done' else 'failed' end,
      finished_at = now(),
      error_code = p_code,
      bytes = coalesce((f ->> 'bytes')::bigint, r.bytes),
      sha256 = coalesce(f ->> 'sha256', r.sha256),
      place = coalesce(f ->> 'place', r.place),
      object_key = coalesce(f ->> 'object_key', r.object_key),
      tables = coalesce((f ->> 'tables')::int, r.tables),
      census = coalesce(f -> 'census', r.census),
      counts = coalesce(f -> 'counts', r.counts)
  where r.id = p_run and r.state = 'running'
  returning r.kind into v_kind;
  if v_kind is not null and p_code is not null and p_alert then
    perform private.alert_count('backup_failed', case v_kind when 'dump' then 'ops.dump' else 'ops.files_sync' end, p_code);
  end if;
end
$$;
