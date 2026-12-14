-- A case OneJur closed is opened again with a click (parity TB-069): back to court, the closing kept in the trail.
create or replace function api.case_reopen(p_case uuid) returns void
language plpgsql volatile security definer set search_path = ''
as $$
declare
  firm uuid := private.court_worker(array['socio', 'advogado', 'controladoria']::core.firm_function[]);
begin
  update cases.cases set stage = 'filed', closed_by_platform_at = null
  where id = p_case and org_id = firm and stage = 'closed' and closed_by_platform_at is not null;
  if not found then
    raise exception 'case_not_reopenable' using errcode = '22023';
  end if;
  perform private.record_audit('cases.reopened', firm, 'case', p_case::text, '{}'::jsonb);
  perform private.record_event('case', p_case::text, firm, 'case.reopened', '{}'::jsonb);
  perform private.enqueue('cases.state', p_case::text, firm);
end
$$;
