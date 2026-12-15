-- A linking by QR still open, as the worker reads it at each step of msg.web_link (the user, 2026-12-15): whose number
-- (a firm's, or OneJur's own when org_id is null), the session already made or the one of the number read again, and
-- when it began. Null once it ended (linked, expired, failed or cancelled).
create or replace function worker.web_link_target(p_link uuid) returns jsonb
language sql stable security definer set search_path = ''
as $$
  select jsonb_build_object('id', l.id, 'org_id', l.org_id, 'session_id', l.session_id, 'state', l.state,
                            'again', l.number_id is not null, 'created_at', l.created_at)
  from msg.web_links l
  where l.id = p_link and l.ended_at is null
$$;
