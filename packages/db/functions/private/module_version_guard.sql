-- A published version of a module is never edited and never deleted (parity IA-025, IA-030): its module, number,
-- manifest and note stay, and it may only be withdrawn. A draft is prepared again (replaced) or discarded.
create or replace function private.module_version_guard()
returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  if tg_op = 'DELETE' then
    if old.status <> 'draft' then
      raise exception 'version_released' using errcode = '55000';
    end if;
    return old;
  end if;
  if old.status <> 'draft' and (new.module_key, new.version, new.manifest, new.note)
     is distinct from (old.module_key, old.version, old.manifest, old.note) then
    raise exception 'version_released' using errcode = '55000';
  end if;
  if new.status is distinct from old.status and not (
    (old.status = 'draft' and new.status = 'published') or (old.status = 'published' and new.status = 'withdrawn')
  ) then
    raise exception 'version_transition' using errcode = '55000';
  end if;
  return new;
end
$$;
