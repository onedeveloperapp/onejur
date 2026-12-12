-- Who manages the firm account disconnects the firm's WhatsApp (parity AT-009), at aal2: cut here first, and its
-- connection ended (the token discarded); the conversations stay. Returns whether it was active.
create or replace function api.whatsapp_disconnect(p_number uuid) returns boolean
language plpgsql volatile security definer set search_path = ''
as $$
declare
  firm uuid := private.firm();
  n msg.numbers;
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
  select * into n from msg.numbers x where x.id = p_number and x.org_id = firm for update;
  if not found then
    raise exception 'number_not_found' using errcode = 'P0002';
  end if;
  if n.state <> 'active' then
    return false;
  end if;
  update msg.numbers set state = 'disconnected', disconnected_at = now(), disconnect_reason = 'by_firm', updated_at = now()
  where id = n.id;
  if n.connection_id is not null then
    perform api.disconnect_connection(n.connection_id);
  end if;
  perform private.record_audit('msg.number_disconnected', firm, 'whatsapp_number', n.id::text,
    jsonb_build_object('provider', n.provider));
  return true;
end
$$;
