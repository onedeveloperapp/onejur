-- A case opened in a module is stamped with the module's latest published version before it is written (parity
-- CA-008, IA-027; the owner, 2026-11-11): it keeps it, and a version withdrawn for a defect sends its cases to the
-- latest published.
drop trigger if exists cases_module_version on cases.cases;
create trigger cases_module_version before insert on cases.cases
  for each row execute function private.stamp_module_version();
