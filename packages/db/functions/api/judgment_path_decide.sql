-- The lawyer decides, at aal2, which way to take after a decision (parity TB-068): only a way the rule opened. The
-- decision is the lawyer's, kept with who and when.
create or replace function api.judgment_path_decide(p_path uuid, p_option text) returns void
language plpgsql volatile security definer set search_path = ''
as $$
declare
  firm uuid := private.court_worker(array['socio', 'advogado']::core.firm_function[]);
  j lawsuits.judgment_paths;
begin
  select * into j from lawsuits.judgment_paths x where x.id = p_path and x.org_id = firm for update;
  if not found then
    raise exception 'path_not_found' using errcode = 'P0002';
  end if;
  if not exists (select 1 from jsonb_array_elements(j.options) o where o ->> 'option' = p_option) then
    raise exception 'path_not_open' using errcode = '22023';
  end if;
  update lawsuits.judgment_paths set decided_option = p_option, decided_by = auth.uid(), decided_at = now()
  where id = j.id;
  perform private.attention_close('lawsuits.judgment_path', firm, 'path', j.id::text);
  perform private.record_audit('lawsuits.path_decided', firm, 'path', j.id::text, jsonb_build_object('option', p_option));
  perform private.record_event('case', j.case_id::text, firm, 'case.path_decided', jsonb_build_object('option', p_option));
end
$$;
