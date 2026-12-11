-- The stamp of a module's version on what is opened in a module (parity IA-027): a row with a module_key and no
-- module_version_id takes the module's latest published version, before it is written. The cases of F3 put it under
-- their insert; a fixture of pgTAP does today (tests/ai/modulos.sql).
create or replace function private.stamp_module_version()
returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  if new.module_key is not null and new.module_version_id is null then
    new.module_version_id := private.module_version_latest(new.module_key);
  end if;
  return new;
end
$$;
