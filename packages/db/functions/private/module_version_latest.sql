-- The latest published version of a module, the one a new case is opened under; null while it has none.
create or replace function private.module_version_latest(p_module text)
returns uuid
language sql stable security definer set search_path = ''
as $$
  select v.id from ref.module_versions v
  where v.module_key = p_module and v.status = 'published'
  order by v.version desc
  limit 1
$$;
