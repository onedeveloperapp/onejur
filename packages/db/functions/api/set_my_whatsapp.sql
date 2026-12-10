-- The person gives their own WhatsApp (parity ID-039; the owner, 2026-11-14): a mobile, typed with or without 55, the
-- area code, the 9 and eight digits. Never a colleague's: a hearing is linked to a person by it. The firm's own number
-- joins the refusal when the firm's channel exists (F4). On the record without the number. Returns changed or unchanged.
create or replace function api.set_my_whatsapp(p_phone text) returns text
language plpgsql volatile security definer set search_path = ''
as $$
declare
  uid uuid := auth.uid();
  firm uuid := private.firm();
  digits text := regexp_replace(coalesce(p_phone, ''), '\D', '', 'g');
  before text;
begin
  if uid is null or not private.aal_ok() then
    raise exception 'no_session' using errcode = '42501';
  end if;
  if digits = '' then
    raise exception 'whatsapp_required' using errcode = '22023';
  end if;
  if char_length(digits) = 11 then
    digits := '55' || digits;
  end if;
  if digits !~ '^55[1-9][1-9]9[0-9]{8}$' then
    raise exception 'whatsapp_invalid' using errcode = '22023';
  end if;
  if firm is not null then
    perform private.team_lock(firm);
    if exists (
      select 1 from core.person_settings s
      join core.memberships m on m.user_id = s.user_id and m.org_id = firm
      where s.user_id <> uid and s.whatsapp = digits
    ) then
      raise exception 'whatsapp_of_colleague' using errcode = '23505';
    end if;
  end if;
  select s.whatsapp into before from core.person_settings s where s.user_id = uid for update;
  if before is not distinct from digits then
    return 'unchanged';
  end if;
  insert into core.person_settings (user_id, whatsapp) values (uid, digits)
  on conflict (user_id) do update set whatsapp = excluded.whatsapp, updated_at = now();
  perform private.record_audit('core.profile_changed', firm, 'profile', uid::text,
    jsonb_build_object('fields', jsonb_build_array('whatsapp')));
  return 'changed';
end
$$;
