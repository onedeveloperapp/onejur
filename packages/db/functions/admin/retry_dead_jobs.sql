-- The operator tries again every job of a kind that died with the same error (parity OP-053): each goes back to the
-- queue, due now, its attempts counted from none. A subject already waiting in the queue needs no second row: the dead
-- one leaves. Audited with how many, never with what a job carries. Answers how many.
create or replace function admin.retry_dead_jobs(p_kind text, p_code text) returns int
language plpgsql volatile security definer set search_path = ''
as $$
declare
  j ops.jobs;
  v int := 0;
begin
  if not private.operator_ok() then
    raise exception 'not_operator' using errcode = '42501';
  end if;
  for j in
    select * from ops.jobs x
    where x.state = 'dead' and x.kind = p_kind and coalesce(x.last_error_code, '') = coalesce(p_code, '')
    order by x.id for update
  loop
    begin
      update ops.jobs x set state = 'queued', attempts = 0, run_at = now(), updated_at = now() where x.id = j.id;
    exception when unique_violation then
      delete from ops.jobs x where x.id = j.id;
    end;
    perform pg_notify('jobs', j.lane);
    v := v + 1;
  end loop;
  if v = 0 then
    raise exception 'jobs_none' using errcode = 'P0002';
  end if;
  perform private.record_audit('admin.jobs_retried', null, 'job_kind', p_kind,
    jsonb_build_object('code', nullif(p_code, ''), 'count', v));
  return v;
end
$$;
