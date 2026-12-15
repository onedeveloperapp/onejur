-- A session OpenWA ended (logged out from the phone and removed), kept on every row that held it, so it is ended once
-- (msg.web_unlink; the user, 2026-12-15).
create or replace function worker.web_unlinked(p_session text) returns void
language plpgsql volatile security definer set search_path = ''
as $$
begin
  update msg.numbers set session_ended_at = now()
  where provider = 'openwa' and phone_number_id = p_session and state = 'disconnected' and session_ended_at is null;
  update msg.web_links set session_ended_at = now()
  where session_id = p_session and ended_at is not null and session_ended_at is null;
  update msg.platform_numbers set session_ended_at = now()
  where session_id = p_session and state = 'disconnected' and session_ended_at is null;
end
$$;
