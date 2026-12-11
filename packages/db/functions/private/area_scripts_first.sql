-- The first script of each of the firm's own areas, asked by OneJur itself once the firm's profile is approved (the
-- script speaks in it): for each own area with no version and no writing owed, so a person's own request or a script
-- already written is never asked again. Called by api.approve_personality and api.save_operation (an area added
-- after the profile), in their transaction.
create or replace function private.area_scripts_first(p_org uuid, p_by uuid) returns void
language plpgsql volatile security definer set search_path = ''
as $$
declare
  v_area uuid;
begin
  if not exists (select 1 from core.firm_personalities p where p.org_id = p_org and p.status = 'approved') then
    return;
  end if;
  for v_area in
    select a.id from core.firm_areas a
    left join ref.law_areas l on l.key = a.law_area
    where a.org_id = p_org and a.removed_at is null and l.module_key is null
      and not exists (select 1 from core.area_scripts s where s.area_id = a.id)
      and not exists (select 1 from core.area_script_writings w where w.area_id = a.id)
  loop
    insert into core.area_script_writings (area_id, org_id, asked_by) values (v_area, p_org, p_by)
    on conflict (area_id) do nothing;
    perform private.enqueue('core.area_script', v_area::text, p_org);
  end loop;
end
$$;
