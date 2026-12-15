-- An operator cuts OneJur's own WhatsApp (the user, 2026-12-15): nothing more goes to the teams' WhatsApp, the lines
-- reserved are skipped at their send, and the session is unlinked from the phone at OpenWA by the worker. Returns
-- whether one was in use.
create or replace function admin.platform_number_disconnect() returns boolean
language plpgsql volatile security definer set search_path = ''
as $$
declare
  p msg.platform_numbers;
begin
  if not private.operator_ok() then
    raise exception 'not_operator' using errcode = '42501';
  end if;
  update msg.platform_numbers
  set state = 'disconnected', disconnected_at = now(), disconnect_reason = 'by_operator', web_state = 'ready',
      web_offline_since = null
  where state = 'active'
  returning * into p;
  if p.id is null then
    return false;
  end if;
  update msg.web_links set state = 'cancelled', qr = null, ended_at = now(), updated_at = now()
  where org_id is null and ended_at is null;
  perform private.enqueue('msg.web_unlink', p.session_id, null, '{}'::jsonb, now());
  perform private.record_audit('msg.platform_number_disconnected', null, 'platform_number', p.id::text, '{}'::jsonb);
  return true;
end
$$;
