-- What came of a reading: done with what passed the form's checks (the reading rule of @onejur/rules ran in the
-- worker; the model's answer stays in the run only while the run keeps it), or failed with the run's code, the
-- refusal's or the file's. Only a reading that still waits changes. A paper of the firm fills, in the same transaction,
-- what the firm's record lacks (private.fill_firm_office, parity ID-023). Returns whether it changed.
create or replace function worker.document_read_done(
  p_read uuid,
  p_run uuid,
  p_ok boolean,
  p_code text,
  p_result jsonb
) returns boolean
language plpgsql volatile security definer set search_path = ''
as $$
declare
  r ai.document_reads;
begin
  if p_ok and (p_result is null or jsonb_typeof(p_result) <> 'object') then
    raise exception 'result_invalid' using errcode = '22023';
  end if;
  update ai.document_reads x
  set status = case when p_ok then 'done' else 'failed' end,
      run_id = p_run,
      result = case when p_ok then p_result end,
      code = case when p_ok then null else coalesce(nullif(p_code, ''), 'failed') end,
      finished_at = now()
  where x.id = p_read and x.status = 'waiting'
  returning x.* into r;
  if r.id is null then
    return false;
  end if;
  -- The accountant's report of a month's payroll becomes the month's lines by itself (F11, TR-065).
  if r.reading = 'payroll' and p_ok then
    perform private.payroll_reading_apply(r.id);
  end if;
  if r.reading = 'firm_paper' and p_ok and (p_result ->> 'matches')::boolean is true then
    perform private.fill_firm_office(r.org_id, p_result -> 'office', case
      when exists (select 1 from docs.files f where f.id = r.file_id and f.purpose = 'letterhead_paper')
      then 'letterhead' else 'document' end);
  end if;
  return true;
end
$$;
