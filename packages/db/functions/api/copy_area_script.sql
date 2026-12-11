-- The person corrects the script in force by hand (parity ID-036): a new draft of the area made of it, which they
-- correct and publish, since a published version is never edited. A draft already there is the one they correct.
-- Answers the draft's id.
drop function if exists api.copy_area_script(uuid);
create or replace function api.copy_area_script(p_version uuid) returns uuid
language plpgsql volatile security definer set search_path = ''
as $$
declare
  v_firm uuid := private.script_manager();
  v core.area_scripts;
  v_draft uuid;
  v_number integer;
begin
  select * into v from core.area_scripts s where s.id = p_version and s.org_id = v_firm;
  if not found or v.status <> 'published' or not private.own_area(v_firm, v.area_id) then
    raise exception 'script_not_found' using errcode = 'P0002';
  end if;
  perform 1 from core.firm_areas a where a.id = v.area_id for update;
  select s.id into v_draft from core.area_scripts s where s.area_id = v.area_id and s.status = 'draft';
  if v_draft is not null then
    return v_draft;
  end if;
  select coalesce(max(s.version), 0) + 1 into v_number from core.area_scripts s where s.area_id = v.area_id;
  insert into core.area_scripts (org_id, area_id, version, script, edited_by, edited_at)
  values (v_firm, v.area_id, v_number, v.script, auth.uid(), now())
  returning id into v_draft;
  perform private.record_audit('core.area_script_copied', v_firm, 'area_script', v_draft::text,
    jsonb_build_object('area', v.area_id, 'from', v.id, 'version', v_number));
  return v_draft;
end
$$;
