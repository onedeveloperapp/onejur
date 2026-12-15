-- A copy begins (ops.dump, ops.files_sync): its row, running, so the operator's console says so while it runs. Who asked
-- for it comes from the job (admin.backup_now); the schedule's has nobody. Answers the run.
create or replace function worker.backup_run_start(p_kind text, p_job bigint) returns bigint
language plpgsql volatile security definer set search_path = ''
as $$
declare
  v_run bigint;
  v_asked uuid;
begin
  select nullif(j.payload ->> 'asked_by', '')::uuid into v_asked from ops.jobs j where j.id = p_job;
  if v_asked is not null and not exists (select 1 from core.profiles p where p.id = v_asked) then
    v_asked := null;
  end if;
  insert into ops.backup_runs (kind, job_id, asked_by) values (p_kind, p_job, v_asked) returning id into v_run;
  return v_run;
end
$$;
