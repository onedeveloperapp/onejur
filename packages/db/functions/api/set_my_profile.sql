-- The person changes their own name and time zone (parity ID-039). The name as at the account's creation, 3 to 120
-- characters; the time zone one the server knows. On the record with the fields that changed, never their values; a
-- new name moves the team's mark, so the frame and the team show it. Returns changed or unchanged.
create or replace function api.set_my_profile(p_name text, p_time_zone text) returns text
language plpgsql volatile security definer set search_path = ''
as $$
declare
  uid uuid := auth.uid();
  clean_name text := btrim(regexp_replace(coalesce(p_name, ''), '\s+', ' ', 'g'));
  zone text := btrim(coalesce(p_time_zone, ''));
  before_name text;
  before_zone text;
  changed text[] := '{}';
begin
  if uid is null or not private.aal_ok() then
    raise exception 'no_session' using errcode = '42501';
  end if;
  if char_length(clean_name) not between 3 and 120 then
    raise exception 'name_short' using errcode = '22023';
  end if;
  if not exists (select 1 from pg_catalog.pg_timezone_names z where z.name = zone) then
    raise exception 'time_zone_invalid' using errcode = '22023';
  end if;
  select p.display_name into before_name from core.profiles p where p.id = uid for update;
  select s.time_zone into before_zone from core.person_settings s where s.user_id = uid for update;
  if clean_name is distinct from before_name then
    update core.profiles set display_name = clean_name, updated_at = now() where id = uid;
    changed := changed || 'name'::text;
  end if;
  if zone is distinct from coalesce(before_zone, 'America/Sao_Paulo') then
    insert into core.person_settings (user_id, time_zone) values (uid, zone)
    on conflict (user_id) do update set time_zone = excluded.time_zone, updated_at = now();
    changed := changed || 'time_zone'::text;
  end if;
  if cardinality(changed) = 0 then
    return 'unchanged';
  end if;
  perform private.record_audit('core.profile_changed', private.firm(), 'profile', uid::text,
    jsonb_build_object('fields', to_jsonb(changed)));
  if 'name' = any (changed) then
    perform private.mark_firm(private.firm(), 'equipe');
  end if;
  return 'changed';
end
$$;
