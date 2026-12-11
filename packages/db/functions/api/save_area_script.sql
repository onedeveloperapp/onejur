-- The person's correction of an area's draft, in place (parity ID-036): within its shape and the rules for everybody
-- (private.area_script_problem), or refused with the problem's code. A published version is never edited: it is
-- copied into a new draft first (api.copy_area_script). On the record with the version.
drop function if exists api.save_area_script(uuid, jsonb);
create or replace function api.save_area_script(p_version uuid, p_script jsonb) returns text
language plpgsql volatile security definer set search_path = ''
as $$
declare
  v_firm uuid := private.script_manager();
  v core.area_scripts;
  v_problem text;
begin
  select * into v from core.area_scripts s where s.id = p_version and s.org_id = v_firm for update;
  if not found or not private.own_area(v_firm, v.area_id) then
    raise exception 'script_not_found' using errcode = 'P0002';
  end if;
  if v.status <> 'draft' then
    raise exception 'not_draft' using errcode = '55000';
  end if;
  v_problem := private.area_script_problem(p_script);
  if v_problem is not null then
    raise exception '%', 'script_' || v_problem using errcode = '22023';
  end if;
  update core.area_scripts set script = p_script, edited_by = auth.uid(), edited_at = now() where id = v.id;
  perform private.record_audit('core.area_script_edited', v_firm, 'area_script', v.id::text,
    jsonb_build_object('area', v.area_id, 'version', v.version));
  return 'saved';
end
$$;
