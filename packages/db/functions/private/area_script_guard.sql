-- A published script of an area is never edited and never deleted (parity ID-036; the rule that a module is versioned
-- as data): its area, number and text stay, and it may only be withdrawn. A draft is corrected in place, published or
-- discarded. The whole area going (the firm's data erased) takes its scripts with it, under app.erasure.
create or replace function private.area_script_guard()
returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  if tg_op = 'DELETE' then
    if old.status in ('published', 'withdrawn') and coalesce(current_setting('app.erasure', true), '') <> 'on'
       and exists (select 1 from core.firm_areas a where a.id = old.area_id) then
      raise exception 'version_released' using errcode = '55000';
    end if;
    return old;
  end if;
  if old.status <> 'draft' and (new.area_id, new.org_id, new.version, new.script)
     is distinct from (old.area_id, old.org_id, old.version, old.script) then
    raise exception 'version_released' using errcode = '55000';
  end if;
  if new.status is distinct from old.status and not (
    (old.status = 'draft' and new.status in ('published', 'discarded'))
    or (old.status = 'published' and new.status = 'withdrawn')
  ) then
    raise exception 'version_transition' using errcode = '55000';
  end if;
  return new;
end
$$;
