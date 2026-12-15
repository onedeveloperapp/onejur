-- Whether the urgent lines of the person's bell reach their own WhatsApp too, from OneJur's number (the user,
-- 2026-12-15); the bell always has them. On the record. Returns changed or unchanged.
create or replace function api.set_my_team_whatsapp(p_on boolean) returns text
language plpgsql volatile security definer set search_path = ''
as $$
declare
  uid uuid := auth.uid();
  before boolean;
begin
  if uid is null or not private.aal_ok() then
    raise exception 'no_session' using errcode = '42501';
  end if;
  if p_on is null then
    raise exception 'invalid' using errcode = '22023';
  end if;
  select s.team_whatsapp into before from core.person_settings s where s.user_id = uid for update;
  if coalesce(before, true) = p_on then
    return 'unchanged';
  end if;
  insert into core.person_settings (user_id, team_whatsapp) values (uid, p_on)
  on conflict (user_id) do update set team_whatsapp = excluded.team_whatsapp, updated_at = now();
  perform private.record_audit('core.profile_changed', private.firm(), 'profile', uid::text,
    jsonb_build_object('fields', jsonb_build_array('team_whatsapp'), 'on', p_on));
  return 'changed';
end
$$;
