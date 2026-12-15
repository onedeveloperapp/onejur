-- Who manages the firm account stops a linking by QR still open (the user, 2026-12-15): the QR goes, the worker stops
-- reading it, and a session made for it alone is ended at OpenWA (msg.web_unlink); the session of a number in use stays.
-- Returns whether it was open.
create or replace function api.web_link_cancel(p_link uuid) returns boolean
language plpgsql volatile security definer set search_path = ''
as $$
declare
  firm uuid := private.firm();
  l msg.web_links;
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
  update msg.web_links
  set state = 'cancelled', qr = null, ended_at = now(), updated_at = now()
  where id = p_link and org_id = firm and ended_at is null
  returning * into l;
  if l.id is null then
    return false;
  end if;
  if l.session_id is not null and l.number_id is null then
    perform private.enqueue('msg.web_unlink', l.session_id, firm, '{}'::jsonb, now());
  end if;
  perform private.record_audit('msg.web_link_cancelled', firm, 'whatsapp_link', l.id::text, '{}'::jsonb);
  return true;
end
$$;
