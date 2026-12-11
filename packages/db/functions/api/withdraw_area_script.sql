-- A published script with a defect, withdrawn with why (parity ID-036): the area's cases and new contacts read the
-- latest published version before it, or none. On the record with the version, never the reason's words.
drop function if exists api.withdraw_area_script(uuid, text);
create or replace function api.withdraw_area_script(p_version uuid, p_reason text) returns text
language plpgsql volatile security definer set search_path = ''
as $$
declare
  v_firm uuid := private.script_manager();
  v core.area_scripts;
  v_reason text := nullif(btrim(regexp_replace(coalesce(p_reason, ''), '\s+', ' ', 'g')), '');
begin
  select * into v from core.area_scripts s where s.id = p_version and s.org_id = v_firm for update;
  if not found or not private.own_area(v_firm, v.area_id) then
    raise exception 'script_not_found' using errcode = 'P0002';
  end if;
  if v.status <> 'published' then
    raise exception 'not_published' using errcode = '55000';
  end if;
  if v_reason is null or char_length(v_reason) not between 3 and 1000 or v_reason ~ '[[:cntrl:]]' then
    raise exception 'reason_invalid' using errcode = '22023';
  end if;
  update core.area_scripts set status = 'withdrawn', withdrawn_by = auth.uid(), withdrawn_at = now(),
    withdraw_reason = v_reason
  where id = v.id;
  perform private.record_audit('core.area_script_withdrawn', v_firm, 'area_script', v.id::text,
    jsonb_build_object('area', v.area_id, 'version', v.version));
  return 'withdrawn';
end
$$;
