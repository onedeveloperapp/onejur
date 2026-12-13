-- One model of the library with its text (parity IA-053, IA-054), for a person of the firm at aal2: the firm's own, or
-- a platform's the firm may read (general, or of a module the firm has). Null when it is neither.
create or replace function api.library_model(p_id uuid) returns jsonb
language sql stable security definer set search_path = ''
as $$
  select coalesce(
    (select jsonb_build_object(
        'id', m.id, 'platform', false, 'name', m.name, 'document', m.document, 'proceeding_kind', m.proceeding_kind,
        'piece_kind', m.piece_kind, 'area_id', m.area_id, 'module_key', m.module_key, 'problem', m.problem,
        'is_default', m.is_default, 'prepared', m.prepared, 'provisional', false,
        'from_platform', m.from_platform, 'body', m.body, 'updated_at', m.updated_at,
        'updated_by', (select p.display_name from core.profiles p where p.id = m.updated_by))
     from docs.models m
     where m.id = p_id and m.org_id = private.firm() and auth.uid() is not null and private.aal_ok()),
    (select jsonb_build_object(
        'id', r.id, 'platform', true, 'name', r.name, 'document', r.document, 'proceeding_kind', r.proceeding_kind,
        'piece_kind', r.piece_kind, 'area_id', null, 'module_key', r.module_key, 'problem', null,
        'is_default', r.is_default, 'prepared', false, 'provisional', r.provisional, 'from_platform', null,
        'body', r.body, 'updated_at', r.updated_at, 'updated_by', null)
     from ref.models r
     where r.id = p_id and r.retired_at is null and auth.uid() is not null and private.firm() is not null
       and private.aal_ok()
       and (r.module_key is null or exists (
         select 1 from core.firm_modules fm where fm.org_id = private.firm() and fm.module_key = r.module_key))))
$$;
