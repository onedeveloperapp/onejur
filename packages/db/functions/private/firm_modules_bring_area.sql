-- A module given to a firm brings its area of law (ref.law_areas.module_key), unless the firm already has it. The area
-- stays if the module is taken: its cases go on naming it, and the firm takes it out in its setup.
create or replace function private.firm_modules_bring_area() returns trigger
language plpgsql volatile security definer set search_path = ''
as $$
begin
  insert into core.firm_areas (org_id, law_area, name, source)
  select new.org_id, l.key, l.name, 'module'
  from ref.law_areas l
  where l.module_key = new.module_key and l.retired_at is null
    and not exists (
      select 1 from core.firm_areas a where a.org_id = new.org_id and a.law_area = l.key and a.removed_at is null
    );
  return null;
end
$$;
