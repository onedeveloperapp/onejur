-- The draft of an area's script the person read becomes the area's script in force (parity ID-036): checked again
-- against the rules, which may have grown since it was written. Only the draft they read: one written since is a new
-- draft and asks its own reading. On the record with the version. The area's board on the Funil takes OneJur's stages of
-- a script (F12).
drop function if exists api.publish_area_script(uuid);
create or replace function api.publish_area_script(p_version uuid) returns text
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
  v_problem := private.area_script_problem(v.script);
  if v_problem is not null then
    raise exception '%', 'script_' || v_problem using errcode = '22023';
  end if;
  update core.area_scripts set status = 'published', published_by = auth.uid(), published_at = now() where id = v.id;
  -- The area's board takes OneJur's stages of a script (F12, MK-002).
  perform private.funnel_stages_ensure(v.area_id);
  perform private.record_audit('core.area_script_published', v_firm, 'area_script', v.id::text,
    jsonb_build_object('area', v.area_id, 'version', v.version));
  return 'published';
end
$$;
