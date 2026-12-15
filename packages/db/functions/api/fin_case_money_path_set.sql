-- Who enters in the books says a case's own path for its released money (FI-053), or takes it back to the firm's (null).
-- With the second factor.
create or replace function api.fin_case_money_path_set(p_case uuid, p_path text) returns void
language plpgsql volatile security definer set search_path = ''
as $$
declare
  firm uuid := private.finance_guard('operate', false);
begin
  if p_path is not null and p_path not in ('firm', 'direct') then
    raise exception 'path' using errcode = '22023';
  end if;
  if not exists (select 1 from cases.cases c where c.id = p_case and c.org_id = firm) then
    raise exception 'case_not_found' using errcode = 'P0002';
  end if;
  insert into fin.case_finance as cf (case_id, org_id, money_path, money_path_by, money_path_at, updated_at)
  values (p_case, firm, p_path, auth.uid(), case when p_path is not null then now() end, now())
  on conflict (case_id) do update
  set money_path = excluded.money_path, money_path_by = excluded.money_path_by, money_path_at = excluded.money_path_at,
      updated_at = excluded.updated_at;
  perform private.record_audit('fin.case_money_path_set', firm, 'case', p_case::text, jsonb_build_object('path', p_path));
  perform private.record_event('case', p_case::text, firm, 'case.money_path_set', jsonb_build_object('path', p_path));
end
$$;
