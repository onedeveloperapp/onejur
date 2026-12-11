-- A module given to a firm brings its area of law (private.firm_modules_bring_area).
drop trigger if exists firm_modules_area on core.firm_modules;
create trigger firm_modules_area after insert on core.firm_modules
  for each row execute function private.firm_modules_bring_area();
