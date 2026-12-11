-- A version is immutable, and a used one is never deleted (private.prompt_version_guard; parity IA-005).
drop trigger if exists prompt_versions_guard on ai.prompt_versions;
create trigger prompt_versions_guard
  before update or delete on ai.prompt_versions
  for each row execute function private.prompt_version_guard();
