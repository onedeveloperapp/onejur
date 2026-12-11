-- Who manages the firm account sends documents for an area's script (parity ID-036): up to three of the firm's own
-- papers per area (files of purpose area_script the firm sent), and OneJur writes the area's script again reading
-- them (api.ask_area_script, the words of a change typed before kept). A paper already there is not counted twice.
-- On the record with how many, never their names. Returns asked.
drop function if exists api.add_area_script_papers(uuid, uuid[]);
create or replace function api.add_area_script_papers(p_area uuid, p_files uuid[]) returns text
language plpgsql volatile security definer set search_path = ''
as $$
declare
  v_firm uuid := private.script_manager();
  v_files uuid[] := array(select distinct x from unnest(coalesce(p_files, '{}')) x where x is not null);
  v_new integer;
begin
  if not private.own_area(v_firm, p_area) then
    raise exception 'area_not_found' using errcode = 'P0002';
  end if;
  if cardinality(v_files) = 0 or cardinality(v_files) > 3 then
    raise exception 'papers_invalid' using errcode = '22023';
  end if;
  if (select count(*) from docs.files f
      where f.id = any(v_files) and f.org_id = v_firm and f.purpose = 'area_script'
        and f.state in ('reserved', 'stored')) <> cardinality(v_files) then
    raise exception 'file_not_found' using errcode = 'P0002';
  end if;
  perform 1 from core.firm_areas a where a.id = p_area for update;
  select count(*) into v_new from unnest(v_files) x
  where not exists (select 1 from core.area_script_papers p where p.area_id = p_area and p.file_id = x);
  if (select count(*) from core.area_script_papers p where p.area_id = p_area) + v_new > 3 then
    raise exception 'papers_too_many' using errcode = '22023';
  end if;
  insert into core.area_script_papers (area_id, file_id, org_id, added_by)
  select p_area, x, v_firm, auth.uid() from unnest(v_files) x
  on conflict (area_id, file_id) do nothing;
  perform private.record_audit('core.area_script_papers_added', v_firm, 'firm_area', p_area::text,
    jsonb_build_object('papers', v_new));
  return api.ask_area_script(p_area, null);
end
$$;
