-- Writes a model of the firm's library (parity IA-053), for a person (api.model_save) or for OneJur, from a document
-- of the firm's (prepared, F5 later): the form of each field, the firm's area (never an area of a module, which
-- is the module itself), a module the firm has, at most library_max_models of the firm and a name used once, and one
-- default per use (the document, the kind of lawsuit, the kind of piece, the area, the module and its problem), the
-- one that was the default stopping being it on the record. The marks of the text were checked by the command, by the
-- rule @onejur/rules/modelos; the database keeps the form. Raises a code the screen says; returns the model.
create or replace function private.model_write(
  p_firm uuid, p_actor uuid, p_id uuid, p_name text, p_document text, p_proceeding_kind text, p_piece_kind text,
  p_area uuid, p_module text, p_problem text, p_body text, p_default boolean, p_from_platform uuid, p_prepared boolean
) returns uuid
language plpgsql volatile security definer set search_path = ''
as $$
declare
  most int := coalesce((select (s.value #>> '{}')::int from ref.settings s where s.key = 'library_max_models'), 40);
  longest int := coalesce((select (s.value #>> '{}')::int from ref.settings s where s.key = 'library_max_body_chars'),
                          150000);
  v_name text := btrim(regexp_replace(coalesce(p_name, ''), '[[:cntrl:]]', ' ', 'g'));
  v_kind text := nullif(btrim(coalesce(p_proceeding_kind, '')), '');
  v_piece text := nullif(btrim(coalesce(p_piece_kind, '')), '');
  v_module text := nullif(btrim(coalesce(p_module, '')), '');
  v_problem text := nullif(btrim(coalesce(p_problem, '')), '');
  v_default boolean := coalesce(p_default, false);
  v_id uuid;
  moved record;
begin
  if char_length(v_name) not between 2 and 120 then
    raise exception 'model_name' using errcode = '22023';
  end if;
  if p_document is null or p_document not in ('peticao', 'peca_processo', 'procuracao', 'contrato',
                                               'declaracao_residencia', 'declaracao_hipossuficiencia') then
    raise exception 'model_document' using errcode = '22023';
  end if;
  -- A paper a person signs serves every lawsuit: it names no kind of lawsuit, area or problem.
  if p_document not in ('peticao', 'peca_processo') then
    v_kind := null;
  elsif v_kind is not null and v_kind not in ('juizado', 'comum') then
    raise exception 'model_kind' using errcode = '22023';
  end if;
  if p_document <> 'peca_processo' then
    v_piece := null;
  elsif v_piece is null or not exists (select 1 from ref.piece_kinds k where k.key = v_piece and k.retired_at is null) then
    raise exception 'model_piece' using errcode = '22023';
  end if;
  if v_module is not null and not exists (
    select 1 from core.firm_modules fm where fm.org_id = p_firm and fm.module_key = v_module
  ) then
    raise exception 'model_module' using errcode = '22023';
  end if;
  if p_area is not null and (p_document <> 'peticao' or v_module is not null or not exists (
    select 1 from core.firm_areas a
    where a.id = p_area and a.org_id = p_firm and a.removed_at is null
      and (a.law_area is null or not exists (
        select 1 from ref.law_areas l where l.key = a.law_area and l.module_key is not null))
  )) then
    raise exception 'model_area' using errcode = '22023';
  end if;
  if v_problem is not null and (p_document <> 'peticao' or v_module is distinct from 'passageiro' or v_problem not in (
    'delay', 'cancellation', 'overbooking', 'missed_connection', 'downgrade', 'baggage_lost', 'baggage_damaged',
    'baggage_delayed', 'other')) then
    raise exception 'model_problem' using errcode = '22023';
  end if;
  if char_length(btrim(coalesce(p_body, ''))) < 20 then
    raise exception 'model_body' using errcode = '22023';
  end if;
  if char_length(p_body) > longest then
    raise exception 'model_too_long' using errcode = '22023';
  end if;
  if p_from_platform is not null and not exists (select 1 from ref.models r where r.id = p_from_platform) then
    p_from_platform := null;
  end if;

  -- Two people of the firm saving at once wait for each other: the count, the name and the default are read after.
  perform pg_advisory_xact_lock(hashtextextended('docs.models:' || p_firm::text, 0));
  if p_id is not null then
    perform 1 from docs.models m where m.id = p_id and m.org_id = p_firm;
    if not found then
      raise exception 'model_not_found' using errcode = 'P0002';
    end if;
  elsif (select count(*) from docs.models m where m.org_id = p_firm) >= most then
    raise exception 'model_too_many' using errcode = '22023';
  end if;
  if exists (select 1 from docs.models m where m.org_id = p_firm and lower(btrim(m.name)) = lower(v_name)
             and m.id is distinct from p_id) then
    raise exception 'model_name_in_use' using errcode = '22023';
  end if;
  if v_default then
    -- The model that was the default of the use stops being it, on the record.
    for moved in
      update docs.models m set is_default = false, updated_by = p_actor, updated_at = now()
      where m.org_id = p_firm and m.is_default and m.document = p_document
        and m.proceeding_kind is not distinct from v_kind and m.piece_kind is not distinct from v_piece
        and m.area_id is not distinct from p_area and m.module_key is not distinct from v_module
        and m.problem is not distinct from v_problem and m.id is distinct from p_id
      returning m.id, m.name
    loop
      perform private.record_audit('docs.model_default_moved', p_firm, 'model', moved.id::text,
                                   jsonb_build_object('name', moved.name));
    end loop;
  end if;

  if p_id is null then
    insert into docs.models (org_id, name, document, proceeding_kind, piece_kind, area_id, module_key, problem, body,
                             is_default, prepared, from_platform, created_by, updated_by)
    values (p_firm, v_name, p_document, v_kind, v_piece, p_area, v_module, v_problem, p_body, v_default,
            coalesce(p_prepared, false), p_from_platform, p_actor, p_actor)
    returning id into v_id;
  else
    update docs.models
    set name = v_name, document = p_document, proceeding_kind = v_kind, piece_kind = v_piece, area_id = p_area,
        module_key = v_module, problem = v_problem, body = p_body, is_default = v_default,
        prepared = coalesce(p_prepared, false), updated_by = p_actor, updated_at = now()
    where id = p_id and org_id = p_firm
    returning id into v_id;
  end if;
  perform private.record_audit('docs.model_saved', p_firm, 'model', v_id::text, jsonb_strip_nulls(jsonb_build_object(
    'name', v_name, 'document', p_document, 'new', p_id is null, 'default', case when v_default then true end,
    'prepared', case when p_prepared then true end)));
  return v_id;
end
$$;
