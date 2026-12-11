-- What came of a reading: done with what passed the form's checks (the reading rule of @onejur/rules ran in the
-- worker; the model's answer stays in the run only while the run keeps it), or failed with the run's code, the
-- refusal's or the file's. Only a reading that still waits changes. Returns whether it changed.
create or replace function worker.document_read_done(
  p_read uuid,
  p_run uuid,
  p_ok boolean,
  p_code text,
  p_result jsonb
) returns boolean
language plpgsql volatile security definer set search_path = ''
as $$
begin
  if p_ok and (p_result is null or jsonb_typeof(p_result) <> 'object') then
    raise exception 'result_invalid' using errcode = '22023';
  end if;
  update ai.document_reads r
  set status = case when p_ok then 'done' else 'failed' end,
      run_id = p_run,
      result = case when p_ok then p_result end,
      code = case when p_ok then null else coalesce(nullif(p_code, ''), 'failed') end,
      finished_at = now()
  where r.id = p_read and r.status = 'waiting';
  return found;
end
$$;
