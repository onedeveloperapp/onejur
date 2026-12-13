-- A sócio or an advogado sets a request for a model aside (parity IA-055), at aal2 and never in a support visit: the
-- request and its file are forgotten; a model it already saved stays in the library.
create or replace function api.model_import_dismiss(p_id uuid) returns void
language plpgsql volatile security definer set search_path = ''
as $$
declare
  firm uuid := private.firm();
  m docs.model_imports;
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
  delete from docs.model_imports where id = p_id and org_id = firm returning * into m;
  if m.id is null then
    raise exception 'model_import_not_found' using errcode = 'P0002';
  end if;
  if m.file_id is not null then
    perform private.file_forget(m.file_id);
  end if;
  perform private.attention_close('docs.model_import_waits', firm, 'model_import', p_id::text);
  perform private.record_audit('docs.model_import_dismissed', firm, 'model_import', p_id::text, '{}'::jsonb);
end
$$;
