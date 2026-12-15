-- How a linking by QR goes, written by the worker (the user, 2026-12-15): the session it made at OpenWA (kept once,
-- so a session is never lost), and the QR to read now, or none while the session starts or the phone authenticates.
-- Returns whether the linking is still open: a false tells the worker to stop and leave the session to be ended.
create or replace function worker.web_link_progress(p_link uuid, p_session text, p_qr text) returns boolean
language plpgsql volatile security definer set search_path = ''
as $$
declare
  l msg.web_links;
begin
  select * into l from msg.web_links x where x.id = p_link for update;
  if l.id is null then
    return false;
  end if;
  -- The session is the linking's once made: a session made for a linking already ended is kept on it too, so the
  -- net of msg.web_unlink ends it at OpenWA.
  if l.session_id is null and p_session is not null then
    update msg.web_links set session_id = p_session, updated_at = now() where id = l.id;
  end if;
  if l.ended_at is not null then
    return false;
  end if;
  update msg.web_links
  set state = case when p_qr is not null then 'qr' else 'starting' end,
      qr = p_qr,
      qr_at = case when p_qr is not null and p_qr is distinct from l.qr then now() else qr_at end,
      updated_at = now()
  where id = l.id;
  return true;
end
$$;
