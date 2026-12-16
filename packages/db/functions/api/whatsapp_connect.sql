-- Who manages the firm account connects the firm's WhatsApp (parity AT-001, AT-005, AT-006, AT-007), at aal2: the
-- number of a connection whose token the vault keeps (the official Cloud API, OpenWA) or of the simulator, which stands
-- where the vendor stands, for a firm whose simulators the operator turned on (the user, 2026-12-16). One number in
-- use per firm: a second is refused while one is active; the same number again
-- is the same row, active again. On the record. Returns the number.
create or replace function api.whatsapp_connect(p_connection uuid, p_provider text, p_phone_number_id text,
  p_waba_id text, p_display_phone text, p_name text) returns uuid
language plpgsql volatile security definer set search_path = ''
as $$
declare
  firm uuid := private.firm();
  v_display text := regexp_replace(coalesce(p_display_phone, ''), '[^0-9]', '', 'g');
  v_id uuid;
begin
  if auth.uid() is null or firm is null or not private.aal_ok() then
    raise exception 'no_firm' using errcode = '42501';
  end if;
  if current_setting('app.visit', true) = 'on' then
    raise exception 'not_in_visit' using errcode = '42501';
  end if;
  if private.firm_role() not in ('owner', 'admin') then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  if p_provider is null or p_provider not in ('meta', 'openwa', 'simulator') then
    raise exception 'provider_invalid' using errcode = '22023';
  end if;
  if p_connection is not null and not exists (
    select 1 from core.connections c where c.id = p_connection and c.org_id = firm and c.owner_id is null) then
    raise exception 'connection_not_found' using errcode = 'P0002';
  end if;
  if p_provider = 'simulator' and not private.firm_stand_ins(firm) then
    raise exception 'simulator_off' using errcode = '42501';
  end if;
  if p_provider <> 'simulator' and p_connection is null then
    raise exception 'connection_required' using errcode = '22023';
  end if;
  select n.id into v_id from msg.numbers n where n.provider = p_provider and n.phone_number_id = p_phone_number_id
  for update;
  if v_id is not null and not exists (select 1 from msg.numbers n where n.id = v_id and n.org_id = firm) then
    raise exception 'number_of_another_firm' using errcode = '42501';
  end if;
  if exists (select 1 from msg.numbers n where n.org_id = firm and n.state = 'active' and n.id is distinct from v_id) then
    raise exception 'number_in_use' using errcode = '23505';
  end if;
  if v_id is null then
    insert into msg.numbers (org_id, connection_id, provider, phone_number_id, waba_id, display_phone, verified_name,
                             connected_by)
    values (firm, p_connection, p_provider, p_phone_number_id, nullif(p_waba_id, ''), v_display,
            nullif(left(btrim(coalesce(p_name, '')), 200), ''), auth.uid())
    returning id into v_id;
  else
    update msg.numbers
    set connection_id = p_connection, state = 'active', disconnected_at = null, disconnect_reason = null,
        display_phone = v_display, verified_name = coalesce(nullif(left(btrim(coalesce(p_name, '')), 200), ''), verified_name),
        connected_by = auth.uid(), connected_at = now(), updated_at = now()
    where id = v_id;
  end if;
  perform private.record_audit('msg.number_connected', firm, 'whatsapp_number', v_id::text,
    jsonb_build_object('provider', p_provider));
  return v_id;
end
$$;
