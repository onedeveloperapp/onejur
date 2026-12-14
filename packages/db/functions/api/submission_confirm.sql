-- The lawyer of a batch confirms, at aal2, the court's summary OneJur held while it learns the system (parity TB-092).
create or replace function api.submission_confirm(p_submission uuid) returns void
language plpgsql volatile security definer set search_path = ''
as $$
declare
  firm uuid := private.court_worker(array['socio', 'advogado']::core.firm_function[]);
begin
  perform private.submission_confirm(p_submission, auth.uid(), firm);
end
$$;
