-- Whether a session of OpenWA may be ended (msg.web_unlink; the user, 2026-12-15): no number in use and no linking
-- still open holds it, so a session that came back into use between the job and its run is never unlinked.
create or replace function worker.web_unlink_due(p_session text) returns boolean
language sql stable security definer set search_path = ''
as $$
  select not exists (select 1 from msg.numbers n where n.provider = 'openwa' and n.phone_number_id = p_session
                     and n.state = 'active')
     and not exists (select 1 from msg.platform_numbers p where p.session_id = p_session and p.state = 'active')
     and not exists (select 1 from msg.web_links l where l.session_id = p_session and l.ended_at is null)
$$;
