-- A sócio or an advogado saves the model OneJur prepared of a document (parity IA-055), at aal2 and never in a support
-- visit, under the name they give and, when they say so, as the default of its use: marked prepared by OneJur, and
-- changed afterwards on its own page like any model of the firm. Returns the model.
create or replace function api.model_import_save(p_id uuid, p_name text, p_default boolean) returns uuid
language plpgsql volatile security definer set search_path = ''
as $$
declare
  firm uuid := private.firm();
  m docs.model_imports;
  v_model uuid;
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
  select * into m from docs.model_imports x where x.id = p_id and x.org_id = firm for update;
  if not found then
    raise exception 'model_import_not_found' using errcode = 'P0002';
  end if;
  if m.status <> 'ready' or m.proposal is null or m.body is null then
    raise exception 'model_import_not_ready' using errcode = '22023';
  end if;
  v_model := private.model_write(firm, auth.uid(), null, coalesce(nullif(btrim(coalesce(p_name, '')), ''),
      m.proposal ->> 'name'), m.proposal ->> 'document', m.proposal ->> 'proceedingKind', m.proposal ->> 'pieceKind',
    null, m.module_key, case when m.module_key = 'passageiro' then m.proposal ->> 'problem' end, m.body,
    coalesce(p_default, false), null, true);
  update docs.model_imports set status = 'saved', held = null, model_id = v_model, updated_at = now() where id = p_id;
  perform private.record_work('docs.model_from_document', firm, null, 'model', v_model::text);
  perform private.model_import_told(p_id);
  return v_model;
end
$$;
