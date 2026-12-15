-- What OpenWA said of a number of WhatsApp Web (msg.web_watch; the user, 2026-12-15): ready, gone (the session no longer
-- exists: the number is disconnected), or anything else (offline since the first reading that said so). A firm's
-- number offline past the setting web_offline_minutes (15) tells who manages the firm account once, on the bell, with
-- the way back in Conexões; one gone tells them at once. OneJur's own number raises an alert to the operators instead.
-- Returns the state written.
create or replace function worker.web_watch_saved(p_kind text, p_id uuid, p_status text) returns text
language plpgsql volatile security definer set search_path = ''
as $$
declare
  n msg.numbers;
  p msg.platform_numbers;
  v_minutes int := coalesce(((select private.knobs()) ->> 'web_offline_minutes')::int, 15);
  v_status text := left(regexp_replace(lower(coalesce(p_status, 'unknown')), '[^a-z_]', '_', 'g'), 40);
  v_since timestamptz;
  v_told timestamptz;
begin
  if p_kind = 'firm' then
    select * into n from msg.numbers x where x.id = p_id and x.provider = 'openwa' and x.state = 'active' for update;
    if n.id is null then
      return 'nothing';
    end if;
    if v_status = 'ready' then
      update msg.numbers set web_state = 'ready', web_offline_since = null, web_told_at = null, web_checked_at = now()
      where id = n.id;
      return 'ready';
    end if;
    if v_status = 'missing' then
      update msg.numbers
      set state = 'disconnected', disconnected_at = now(), disconnect_reason = 'session_gone', web_state = null,
          web_offline_since = null, session_ended_at = now(), web_checked_at = now(), updated_at = now()
      where id = n.id;
      perform private.notify(m.user_id, n.org_id, 'conversas', 'atendimento.bell_web_gone',
        'web_gone:' || n.id::text || ':' || m.user_id::text, '{}'::jsonb, '/settings/conexoes')
      from core.memberships m where m.org_id = n.org_id and m.role in ('owner', 'admin');
      return 'gone';
    end if;
    v_since := coalesce(n.web_offline_since, now());
    v_told := n.web_told_at;
    if v_told is null and v_since <= now() - make_interval(mins => v_minutes) then
      perform private.notify(m.user_id, n.org_id, 'conversas', 'atendimento.bell_web_offline',
        'web_offline:' || n.id::text || ':' || extract(epoch from v_since)::bigint::text || ':' || m.user_id::text,
        '{}'::jsonb, '/settings/conexoes')
      from core.memberships m where m.org_id = n.org_id and m.role in ('owner', 'admin');
      v_told := now();
    end if;
    update msg.numbers set web_state = 'offline', web_offline_since = v_since, web_told_at = v_told, web_checked_at = now()
    where id = n.id;
    return 'offline';
  elsif p_kind = 'platform' then
    select * into p from msg.platform_numbers x where x.id = p_id and x.state = 'active' for update;
    if p.id is null then
      return 'nothing';
    end if;
    if v_status = 'ready' then
      update msg.platform_numbers set web_state = 'ready', web_offline_since = null, web_told_at = null,
                                      web_checked_at = now()
      where id = p.id;
      return 'ready';
    end if;
    if v_status = 'missing' then
      update msg.platform_numbers
      set state = 'disconnected', disconnected_at = now(), disconnect_reason = 'session_gone', web_state = 'ready',
          web_offline_since = null, session_ended_at = now(), web_checked_at = now()
      where id = p.id;
      perform private.alert_count('platform_whatsapp', 'gone', v_status);
      return 'gone';
    end if;
    v_since := coalesce(p.web_offline_since, now());
    v_told := p.web_told_at;
    if v_told is null and v_since <= now() - make_interval(mins => v_minutes) then
      perform private.alert_count('platform_whatsapp', 'offline', v_status);
      v_told := now();
    end if;
    update msg.platform_numbers set web_state = 'offline', web_offline_since = v_since, web_told_at = v_told,
                                    web_checked_at = now()
    where id = p.id;
    return 'offline';
  end if;
  raise exception 'kind_invalid' using errcode = '22023';
end
$$;
