-- A sócio, an advogado or the controladoria asks the filing package of a lawsuit, or asks it built again (parity
-- TB-072). Returns the package.
create or replace function api.package_request(p_lawsuit uuid) returns uuid
language plpgsql volatile security definer set search_path = ''
as $$
declare
  firm uuid := private.court_worker(array['socio', 'advogado', 'controladoria']::core.firm_function[]);
  v_id uuid;
begin
  if not exists (select 1 from lawsuits.lawsuits l where l.id = p_lawsuit and l.org_id = firm) then
    raise exception 'lawsuit_not_found' using errcode = 'P0002';
  end if;
  v_id := private.package_start(p_lawsuit, false);
  if v_id is null then
    raise exception 'package_not_now' using errcode = '22023';
  end if;
  perform private.record_audit('filing.package_requested', firm, 'package', v_id::text, '{}'::jsonb);
  return v_id;
end
$$;
