-- The operator discards every job of a kind that died with the same error, with the reason (parity OP-053). The job is
-- never the truth: what it did for is the domain's row, and where that is still due the hourly net asks for it again.
-- Audited with the reason and how many. Answers how many.
create or replace function admin.discard_dead_jobs(p_kind text, p_code text, p_reason text) returns int
language plpgsql volatile security definer set search_path = ''
as $$
declare
  v_reason text := btrim(coalesce(p_reason, ''));
  v int;
begin
  if not private.operator_ok() then
    raise exception 'not_operator' using errcode = '42501';
  end if;
  if char_length(v_reason) not between 3 and 600 then
    raise exception 'reason_invalid' using errcode = '22023';
  end if;
  delete from ops.jobs x
  where x.state = 'dead' and x.kind = p_kind and coalesce(x.last_error_code, '') = coalesce(p_code, '');
  get diagnostics v = row_count;
  if v = 0 then
    raise exception 'jobs_none' using errcode = 'P0002';
  end if;
  perform private.record_audit('admin.jobs_discarded', null, 'job_kind', p_kind,
    jsonb_build_object('code', nullif(p_code, ''), 'count', v, 'reason', v_reason));
  return v;
end
$$;
