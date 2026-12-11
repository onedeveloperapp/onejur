-- A published version of a module is immutable, and only withdrawn (private.module_version_guard; parity IA-025).
drop trigger if exists module_versions_guard on ref.module_versions;
create trigger module_versions_guard
  before update or delete on ref.module_versions
  for each row execute function private.module_version_guard();
