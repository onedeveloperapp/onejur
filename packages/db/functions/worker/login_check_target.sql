-- What OneJur's browser reads to check a court login the lawyer just gave (parity TB-088): the court's screen of its
-- system, for a login still in force and never checked since it was sealed. Null otherwise.
create or replace function worker.login_check_target(p_connection uuid) returns jsonb
language sql stable security definer set search_path = ''
as $$
  select jsonb_build_object('org_id', c.org_id, 'connection_id', c.id,
    'system', jsonb_build_object('key', s.key, 'host', s.host, 'start_path', coalesce(s.start_path, '/'),
      'login_kind', s.login_kind))
  from core.connections c
  join ref.screen_systems s on s.court = upper(split_part(c.provider, '.', 2)) and s.system = split_part(c.provider, '.', 3)
  where c.id = p_connection and c.custody = 'court_login' and c.status in ('connected', 'error')
    and (c.court_checked_at is null
         or c.court_checked_at < (select x.created_at from custody.secrets x where x.connection_id = c.id))
$$;
