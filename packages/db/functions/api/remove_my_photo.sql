-- The person takes their photo away (parity ID-039): their initials stand for them again, and the file goes. Returns
-- removed or unchanged.
create or replace function api.remove_my_photo() returns text
language plpgsql volatile security definer set search_path = ''
as $$
declare
  v_firm uuid := private.firm();
  v_before uuid;
begin
  if auth.uid() is null or v_firm is null or not private.aal_ok() then
    raise exception 'no_firm' using errcode = '42501';
  end if;
  if current_setting('app.visit', true) = 'on' then
    raise exception 'in_visit' using errcode = '42501';
  end if;
  select m.photo_file_id into v_before from core.memberships m
  where m.org_id = v_firm and m.user_id = auth.uid() for update;
  if v_before is null then
    return 'unchanged';
  end if;
  update core.memberships m set photo_file_id = null where m.org_id = v_firm and m.user_id = auth.uid();
  perform private.photo_take_back(v_before, v_firm);
  perform private.record_audit('core.photo_removed', v_firm, 'person', auth.uid()::text);
  return 'removed';
end
$$;
