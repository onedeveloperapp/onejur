-- The operator writes a model of the platform (parity IA-054): a new one, or a change of one. A module's model is
-- versioned as data (the owner of ONE, 2026-11-11): its change is a new model in its place, the old one retired, so a
-- published version of the module keeps naming the text it was published with; a general model changes where it is.
-- The default of a use (the document, the kind of lawsuit, the kind of piece and the module) is one: the one before
-- stops being it. The marks were checked by the command (@onejur/rules/modelos). Audited. Returns the model.
create or replace function admin.save_platform_model(
  p_id uuid, p_name text, p_document text, p_proceeding_kind text, p_piece_kind text, p_module text, p_body text,
  p_instructions text, p_default boolean, p_provisional boolean
) returns uuid
language plpgsql volatile security definer set search_path = ''
as $$
declare
  v_old ref.models;
  v_id uuid;
  v_kind text := nullif(btrim(coalesce(p_proceeding_kind, '')), '');
  v_piece text := nullif(btrim(coalesce(p_piece_kind, '')), '');
  v_module text := nullif(btrim(coalesce(p_module, '')), '');
begin
  if not private.operator_ok() then
    raise exception 'not_operator' using errcode = '42501';
  end if;
  if char_length(btrim(coalesce(p_name, ''))) not between 2 and 120 then
    raise exception 'model_name' using errcode = '22023';
  end if;
  if p_document is null or p_document not in ('peticao', 'peca_processo', 'procuracao', 'contrato',
                                               'declaracao_residencia', 'declaracao_hipossuficiencia') then
    raise exception 'model_document' using errcode = '22023';
  end if;
  if p_document not in ('peticao', 'peca_processo') then
    v_kind := null;
  end if;
  if p_document <> 'peca_processo' then
    v_piece := null;
  elsif v_piece is null or not exists (select 1 from ref.piece_kinds k where k.key = v_piece) then
    raise exception 'model_piece' using errcode = '22023';
  end if;
  if v_module is not null and not exists (select 1 from ref.modules m where m.key = v_module) then
    raise exception 'model_module' using errcode = '22023';
  end if;
  if char_length(btrim(coalesce(p_body, ''))) < 20 then
    raise exception 'model_body' using errcode = '22023';
  end if;
  if p_id is not null then
    select * into v_old from ref.models r where r.id = p_id and r.retired_at is null for update;
    if not found then
      raise exception 'model_not_found' using errcode = 'P0002';
    end if;
  end if;
  if coalesce(p_default, false) then
    update ref.models r set is_default = false, updated_at = now()
    where r.is_default and r.retired_at is null and r.document = p_document
      and r.proceeding_kind is not distinct from v_kind and r.piece_kind is not distinct from v_piece
      and r.module_key is not distinct from v_module and r.id is distinct from p_id;
  end if;
  if v_old.id is not null and v_old.module_key is null and v_module is null then
    update ref.models
    set name = btrim(p_name), document = p_document, proceeding_kind = v_kind, piece_kind = v_piece, body = p_body,
        instructions = nullif(btrim(coalesce(p_instructions, '')), ''), is_default = coalesce(p_default, false),
        provisional = coalesce(p_provisional, true), updated_at = now()
    where id = v_old.id
    returning id into v_id;
  else
    if v_old.id is not null then
      update ref.models set retired_at = now(), is_default = false, updated_at = now() where id = v_old.id;
    end if;
    insert into ref.models (name, document, proceeding_kind, piece_kind, module_key, body, instructions, provisional,
                            is_default, position)
    values (btrim(p_name), p_document, v_kind, v_piece, v_module, p_body,
            nullif(btrim(coalesce(p_instructions, '')), ''), coalesce(p_provisional, true), coalesce(p_default, false),
            coalesce(v_old.position, (select coalesce(max(r.position), 0) + 10 from ref.models r)))
    returning id into v_id;
  end if;
  perform private.record_audit('admin.platform_model_saved', null, 'platform_model', v_id::text,
    jsonb_strip_nulls(jsonb_build_object('name', btrim(p_name), 'module', v_module, 'replaces', v_old.id)));
  return v_id;
end
$$;
