-- What came of a use of a custody (parity ID-059, ID-060): done, with how many files or filings it covered, or failed
-- with a short code. A use is finished once; one of another firm or connection is not found. The refusal of the PSC or
-- the court also ends the custody, by worker.custody_end. Answers done, failed, unchanged or not_found.
create or replace function worker.custody_finish(
  p_org uuid,
  p_connection uuid,
  p_use uuid,
  p_ok boolean,
  p_count integer default null,
  p_error text default null
) returns text
language plpgsql volatile security definer set search_path = ''
as $$
declare
  u core.custody_uses;
begin
  if p_ok is null or (not p_ok and (p_error is null or p_error !~ '^[a-z][a-z0-9_]{1,63}$')) then
    raise exception 'error_code_invalid' using errcode = '22023';
  end if;
  select * into u from core.custody_uses x
  where x.id = p_use and x.org_id = p_org and x.connection_id = p_connection for update;
  if u.id is null then
    return 'not_found';
  end if;
  if u.status <> 'opened' then
    return 'unchanged';
  end if;
  update core.custody_uses x
  set status = case when p_ok then 'done' else 'failed' end, finished_at = now(),
      error_code = case when p_ok then null else p_error end, item_count = p_count
  where x.id = u.id;
  perform private.record_audit('custody.used', u.org_id, 'connection', p_connection::text,
    jsonb_strip_nulls(jsonb_build_object('use', u.id, 'purpose', u.purpose, 'ok', p_ok, 'count', p_count,
      'error', case when p_ok then null else p_error end)));
  return case when p_ok then 'done' else 'failed' end;
end
$$;
