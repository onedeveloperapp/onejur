-- A sócio or an advogado removes a model of the firm's library (parity IA-053), at aal2 and never in a support visit:
-- the use it was the default of goes back to the platform's model, where there is one, until another is chosen.
create or replace function api.model_remove(p_id uuid) returns void
language plpgsql volatile security definer set search_path = ''
as $$
declare
  firm uuid := private.firm();
  v_name text;
begin
  if auth.uid() is null or firm is null or not private.aal_ok() then
    raise exception 'no_firm' using errcode = '42501';
  end if;
  if current_setting('app.visit', true) = 'on' then
    raise exception 'not_in_visit' using errcode = '42501';
  end if;
  if private.firm_function() is null or private.firm_function() not in ('socio', 'advogado') then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  delete from docs.models where id = p_id and org_id = firm returning name into v_name;
  if v_name is null then
    raise exception 'model_not_found' using errcode = 'P0002';
  end if;
  perform private.record_audit('docs.model_removed', firm, 'model', p_id::text, jsonb_build_object('name', v_name));
end
$$;
