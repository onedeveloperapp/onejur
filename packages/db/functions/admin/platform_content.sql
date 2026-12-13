-- The platform's content for the operator's console (parity IA-054; docs/PLANO.md F5, /admin/conteudo): its models with
-- their texts and instructions, live and retired, and its verified sources, live and retired; with the modules and the
-- kinds of a piece a model may name. Never anything of a firm. Only the operator, at aal2.
create or replace function admin.platform_content() returns jsonb
language plpgsql stable security definer set search_path = ''
as $$
begin
  if not private.operator_ok() then
    raise exception 'not_operator' using errcode = '42501';
  end if;
  return jsonb_build_object(
    'models', coalesce((
      select jsonb_agg(jsonb_build_object(
          'id', r.id, 'name', r.name, 'document', r.document, 'proceeding_kind', r.proceeding_kind,
          'piece_kind', r.piece_kind, 'module_key', r.module_key, 'body', r.body, 'instructions', r.instructions,
          'provisional', r.provisional, 'is_default', r.is_default, 'position', r.position, 'updated_at', r.updated_at,
          'retired_at', r.retired_at)
        order by r.retired_at is not null, r.module_key nulls first, r.position, r.name)
      from ref.models r), '[]'::jsonb),
    'sources', coalesce((
      select jsonb_agg(jsonb_build_object(
          'key', s.key, 'kind', s.kind, 'citation', s.citation, 'title', s.title, 'quote', s.quote,
          'quote_before', s.quote_before, 'source_url', s.source_url, 'note', s.note, 'in_force_from', s.in_force_from,
          'module_key', s.module_key, 'verified_at', s.verified_at, 'retired_at', s.retired_at,
          'retired_reason', s.retired_reason)
        order by s.retired_at is not null, s.module_key nulls first, s.kind, s.citation)
      from ref.legal_sources s), '[]'::jsonb),
    'modules', coalesce((select jsonb_agg(jsonb_build_object('key', m.key, 'name', m.name) order by m.position)
                         from ref.modules m), '[]'::jsonb),
    'piece_kinds', coalesce((select jsonb_agg(jsonb_build_object('key', k.key, 'name', k.name) order by k.position)
                             from ref.piece_kinds k where k.retired_at is null), '[]'::jsonb));
end
$$;
