-- The numbers of WhatsApp Web the worker asks OpenWA about every few minutes (msg.web_watch; the user, 2026-12-15):
-- each firm's in use and OneJur's own, by their session.
create or replace function worker.web_watch_targets() returns jsonb
language sql stable security definer set search_path = ''
as $$
  select coalesce(jsonb_agg(t), '[]'::jsonb)
  from (
    select 'firm' as kind, n.id, n.phone_number_id as session_id
    from msg.numbers n
    where n.provider = 'openwa' and n.state = 'active'
    union all
    select 'platform', p.id, p.session_id
    from msg.platform_numbers p
    where p.state = 'active'
  ) t
$$;
