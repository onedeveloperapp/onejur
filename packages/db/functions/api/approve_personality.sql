-- The draft of the profile who manages the firm account read becomes the firm's profile (parity ID-035); the one
-- before it is kept, superseded. Only the draft they read: one written since is a new draft and asks its own reading.
-- Never in a support visit. On the record with the version.
drop function if exists api.approve_personality(uuid);
create or replace function api.approve_personality(p_version uuid) returns text
language plpgsql volatile security definer set search_path = ''
as $$
declare
  v_firm uuid := private.firm();
  v_role core.firm_role := private.firm_role();
  v_number integer;
begin
  if auth.uid() is null or v_firm is null then
    raise exception 'no_firm' using errcode = '42501';
  end if;
  if current_setting('app.visit', true) = 'on' then
    raise exception 'in_visit' using errcode = '42501';
  end if;
  if not private.aal_ok() then
    raise exception 'factor_due' using errcode = '42501';
  end if;
  if v_role is null or v_role not in ('owner', 'admin') then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  select p.version into v_number from core.firm_personalities p
  where p.id = p_version and p.org_id = v_firm and p.status = 'draft'
  for update;
  if v_number is null then
    raise exception 'personality_not_found' using errcode = 'P0002';
  end if;
  update core.firm_personalities set status = 'superseded' where org_id = v_firm and status = 'approved';
  update core.firm_personalities set status = 'approved', approved_by = auth.uid(), approved_at = now()
  where id = p_version;
  perform private.record_audit('core.personality_approved', v_firm, 'personality', p_version::text,
    jsonb_build_object('version', v_number));
  -- With the profile approved, OneJur writes the first script of each of the firm's own areas (ID-036).
  perform private.area_scripts_first(v_firm, auth.uid());
  return 'approved';
end
$$;
