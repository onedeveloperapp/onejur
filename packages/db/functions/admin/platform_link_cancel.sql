-- An operator stops a linking of OneJur's WhatsApp still open (the user, 2026-12-15): the QR goes, and a session made
-- for it alone is ended at OpenWA; the session of the number in use stays. Returns whether it was open.
create or replace function admin.platform_link_cancel(p_link uuid) returns boolean
language plpgsql volatile security definer set search_path = ''
as $$
declare
  l msg.web_links;
begin
  if not private.operator_ok() then
    raise exception 'not_operator' using errcode = '42501';
  end if;
  update msg.web_links
  set state = 'cancelled', qr = null, ended_at = now(), updated_at = now()
  where id = p_link and org_id is null and ended_at is null
  returning * into l;
  if l.id is null then
    return false;
  end if;
  if l.session_id is not null and l.number_id is null then
    perform private.enqueue('msg.web_unlink', l.session_id, null, '{}'::jsonb, now());
  end if;
  perform private.record_audit('msg.platform_link_cancelled', null, 'whatsapp_link', l.id::text, '{}'::jsonb);
  return true;
end
$$;
