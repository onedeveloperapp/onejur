-- The drill ends with its report's code ('passed' or the first thing that failed), what it measured (where the copy
-- lived, the tables restored, the statements the restore refused, the isolation between two firms, the erasures
-- replayed). A drill that did not pass is told to the operators (alert drill_failed): a copy that does not restore
-- protects nothing.
create or replace function worker.drill_end(p_drill bigint, p_report text, p_facts jsonb) returns void
language plpgsql volatile security definer set search_path = ''
as $$
declare
  f jsonb := coalesce(p_facts, '{}'::jsonb);
  v_id bigint;
begin
  update ops.restore_drills d
  set state = case when p_report = 'passed' then 'passed' else 'failed' end,
      finished_at = now(),
      report_code = p_report,
      storage = coalesce(f ->> 'storage', d.storage),
      tables_restored = coalesce((f ->> 'tables_restored')::int, d.tables_restored),
      restore_errors = coalesce((f ->> 'restore_errors')::int, d.restore_errors),
      isolation = coalesce(f -> 'isolation', d.isolation),
      erasures_replayed = coalesce((f ->> 'erasures_replayed')::int, d.erasures_replayed)
  where d.id = p_drill and d.state = 'running'
  returning d.id into v_id;
  if v_id is not null and p_report <> 'passed' then
    perform private.alert_count('drill_failed', 'ops.restore_drill', p_report);
  end if;
end
$$;
