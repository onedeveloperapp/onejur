-- The version a piece of a module's work reads (parity IA-027, IA-030): the one it was opened under while that one is
-- published, else (withdrawn for a defect, of another module, or none) the module's latest published; null when the
-- module has no published version.
create or replace function private.module_version_effective(p_module text, p_version uuid)
returns uuid
language sql stable security definer set search_path = ''
as $$
  select coalesce(
    (select v.id from ref.module_versions v
     where v.id = p_version and v.module_key = p_module and v.status = 'published'),
    private.module_version_latest(p_module)
  )
$$;
