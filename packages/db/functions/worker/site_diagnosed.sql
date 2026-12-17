-- What a reading of a site found (parity MK-055; site.diagnose), kept in the transaction that ends the job:
-- @onejur/presence's report, or why the site could not be read (p_problem). On OneJur's ledger when read. Answers what
-- it did.
create or replace function worker.site_diagnosed(p_diagnosis uuid, p_result jsonb, p_problem text) returns text
language plpgsql volatile security definer set search_path = ''
as $$
declare
  d site.site_diagnoses;
begin
  select * into d from site.site_diagnoses x where x.id = p_diagnosis for update;
  if not found or d.state <> 'waiting' then
    return 'stale';
  end if;
  if p_result is not null and (jsonb_typeof(p_result) <> 'object' or octet_length(p_result::text) > 200000) then
    raise exception 'output_invalid' using errcode = '22023';
  end if;
  update site.site_diagnoses
  set state = case when p_result is not null then 'done' else 'failed' end, result = p_result,
      problem = case when p_result is null then coalesce(p_problem, 'unreadable') else p_problem end,
      checked_at = now()
  where id = d.id;
  if p_result is not null then
    perform private.record_work('site.diagnosed', d.org_id, null, 'site_diagnosis', d.id::text);
  end if;
  return case when p_result is not null then 'done' else 'failed' end;
end
$$;
