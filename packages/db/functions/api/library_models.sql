-- The models of the firm's library (parity IA-053, IA-054, IA-059; docs/PLANO.md F5), for a person of the firm at aal2,
-- in one read, without their texts (a model's text is read by api.library_model, on its own page): the firm's, with who
-- changed each last and when; the platform's, general first, a module's only when the person chose that module
-- (p_module) and the firm has it (2026-12-05); what a form offers (the kinds of a piece, the firm's areas that are not a
-- module's, the module chosen when the firm has it); the modules the firm has, for the library's "Área" filter, which
-- offers a module only to a firm that contracted it; the limit; and whether the reader may write. Null for no firm.
create or replace function api.library_models(p_module text default null) returns jsonb
language sql stable security definer set search_path = ''
as $$
  with chosen as (
    select fm.module_key as key
    from core.firm_modules fm
    where fm.org_id = private.firm() and fm.module_key = p_module
  )
  select jsonb_build_object(
    'can_write', private.firm_function() in ('socio', 'advogado') and current_setting('app.visit', true) is distinct from 'on',
    'max', coalesce((select (s.value #>> '{}')::int from ref.settings s where s.key = 'library_max_models'), 40),
    'module', (select c.key from chosen c),
    'module_name', (select m.name from ref.modules m where m.key = (select c.key from chosen c)),
    'modules', coalesce((
      select jsonb_agg(jsonb_build_object('key', m.key, 'name', m.name) order by m.name)
      from core.firm_modules fm join ref.modules m on m.key = fm.module_key
      where fm.org_id = me.org_id), '[]'::jsonb),
    'firm', coalesce((
      select jsonb_agg(jsonb_build_object(
          'id', m.id, 'name', m.name, 'document', m.document, 'proceeding_kind', m.proceeding_kind,
          'piece_kind', m.piece_kind, 'piece_kind_name', k.name, 'area_id', m.area_id, 'area_name', a.name,
          'module_key', m.module_key, 'problem', m.problem, 'is_default', m.is_default,
          'prepared', m.prepared, 'from_platform', m.from_platform is not null,
          'updated_at', m.updated_at, 'updated_by', (select p.display_name from core.profiles p where p.id = m.updated_by),
          'chars', char_length(m.body))
        order by m.document, m.module_key nulls first, m.piece_kind, m.is_default desc, lower(m.name))
      from docs.models m
      left join ref.piece_kinds k on k.key = m.piece_kind
      left join core.firm_areas a on a.id = m.area_id
      where m.org_id = me.org_id
        -- A module's model shows only once that module is chosen; the general view shows the general ones.
        and (m.module_key is null or m.module_key = (select c.key from chosen c))
    ), '[]'::jsonb),
    'platform', coalesce((
      select jsonb_agg(jsonb_build_object(
          'id', r.id, 'name', r.name, 'document', r.document, 'proceeding_kind', r.proceeding_kind,
          'piece_kind', r.piece_kind, 'piece_kind_name', k.name, 'module_key', r.module_key,
          'provisional', r.provisional, 'is_default', r.is_default, 'chars', char_length(r.body))
        order by r.module_key nulls first, r.position, r.name)
      from ref.models r
      left join ref.piece_kinds k on k.key = r.piece_kind
      where r.retired_at is null and (r.module_key is null or r.module_key = (select c.key from chosen c))
    ), '[]'::jsonb),
    'piece_kinds', coalesce((
      select jsonb_agg(jsonb_build_object('key', k.key, 'name', k.name) order by k.position)
      from ref.piece_kinds k where k.retired_at is null
    ), '[]'::jsonb),
    'areas', coalesce((
      select jsonb_agg(jsonb_build_object('id', a.id, 'name', a.name) order by lower(a.name))
      from core.firm_areas a
      where a.org_id = me.org_id and a.removed_at is null
        and (a.law_area is null or not exists (
          select 1 from ref.law_areas l where l.key = a.law_area and l.module_key is not null))
    ), '[]'::jsonb))
  from core.memberships me
  where me.user_id = auth.uid() and me.org_id = private.firm() and private.aal_ok()
$$;
