-- A published script of an area stays as it was published (private.area_script_guard).
drop trigger if exists area_scripts_guard on core.area_scripts;
create trigger area_scripts_guard before update or delete on core.area_scripts
  for each row execute function private.area_script_guard();
