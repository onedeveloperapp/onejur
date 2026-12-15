-- A pending run of a POP applied by OneJur (parity TR-035, TR-061, TR-063): its tasks made with the days work.pop_apply
-- counted by the rule (p_days, one per step, with p_rule), the run applied; on the case's timeline, the trail and the
-- record of what OneJur did. A POP archived or gone meanwhile, or days the rule could not count, end the run as failed
-- with the code. Returns how many tasks it made.
create or replace function worker.pop_run_apply(p_run uuid, p_days jsonb, p_rule text, p_failure text) returns int
language plpgsql volatile security definer set search_path = ''
as $$
declare
  r work.pop_runs;
  p work.pops;
  v_made int;
  v_failure text := nullif(btrim(coalesce(p_failure, '')), '');
begin
  select * into r from work.pop_runs x where x.id = p_run and x.status = 'pending' for update;
  if not found then
    return 0;
  end if;
  select * into p from work.pops x where x.id = r.pop_id and x.archived_at is null;
  if p.id is null then
    v_failure := 'pop_gone';
  elsif v_failure is null and (p_days is null or jsonb_typeof(p_days) <> 'array'
        or jsonb_array_length(p_days) <> jsonb_array_length(p.steps) or coalesce(p_rule, '') !~ '^[a-z]+-v[0-9]+$') then
    v_failure := 'days_failed';
  end if;
  if v_failure is not null then
    update work.pop_runs set status = 'failed', failure = left(regexp_replace(v_failure, '[^a-z_]', '_', 'g'), 40)
    where id = r.id;
    return 0;
  end if;
  update work.pop_runs set status = 'applied', rule_version = p_rule, applied_at = now() where id = r.id;
  perform private.task_columns_seed(r.org_id);
  v_made := private.pop_make_tasks(r.id, p_days, null);
  if r.case_id is not null then
    perform private.record_event('case', r.case_id::text, r.org_id, 'case.pop_applied',
      jsonb_build_object('pop', p.id, 'tasks', v_made));
  end if;
  perform private.record_audit('work.pop_applied_by_one', r.org_id, 'pop_run', r.id::text,
    jsonb_build_object('pop', p.id, 'trigger', r.trigger, 'case', r.case_id, 'tasks', v_made));
  perform private.record_work('work.pop_applied', r.org_id, r.case_id, 'pop_run', r.id::text);
  return v_made;
end
$$;
