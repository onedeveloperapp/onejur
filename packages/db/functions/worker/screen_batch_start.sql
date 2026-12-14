-- OneJur's browser (or the lawyer's extension) takes a batch the lawyer approved for that way, under a new number
-- (parity TB-089): one approved, or one whose runner went quiet for fifteen minutes. The court's screen as OneJur knows
-- it, the lawyer's sealed court login for the browser, and whether OneJur still learns the system (no trusted path:
-- the first filing stops at the court's summary for the lawyer's word), with the trusted path when there is one. A
-- system closed since, or a login gone, stops the batch with why. Null when nothing is due.
create or replace function worker.screen_batch_start(p_batch uuid, p_way text) returns jsonb
language plpgsql volatile security definer set search_path = ''
as $$
declare
  b filing.batches;
  s ref.screen_systems;
  m ref.screen_maps;
  v_conn uuid;
begin
  select * into b from filing.batches x where x.id = p_batch and x.way = p_way for update;
  if not found or not (b.status = 'approved'
                       or (b.status in ('running', 'waiting') and b.claimed_at < now() - interval '15 minutes')) then
    return null;
  end if;
  select * into s from ref.screen_systems x where x.key = private.screen_key_of(b.system_key);
  if s.key is null or not (p_way = any (s.ways)) then
    perform private.screen_batch_stop(b.id, 'system_closed');
    return null;
  end if;
  if p_way = 'browser' then
    select c.id into v_conn from core.connections c
    where c.org_id = b.org_id and c.owner_id = b.user_id and c.custody = 'court_login'
      and c.provider = 'court.' || lower(s.court) || '.' || s.system and c.status in ('connected', 'error')
    order by c.created_at desc limit 1;
    if v_conn is null then
      perform private.screen_batch_stop(b.id, 'court_login_missing');
      return null;
    end if;
  end if;
  update filing.batches set status = 'running', claims = claims + 1, claimed_at = now(), waiting_for = null,
    turn = 'platform'
  where id = b.id returning * into b;
  select * into m from ref.screen_maps x where x.system_key = s.key and x.status = 'trusted';
  return jsonb_build_object(
    'batch_id', b.id, 'claim', b.claims, 'org_id', b.org_id, 'user_id', b.user_id, 'connection_id', v_conn,
    'system', jsonb_build_object('key', s.key, 'name', s.name, 'host', s.host, 'entry', s.entry_path,
      'start_path', coalesce(s.start_path, '/'), 'login_kind', s.login_kind),
    'learning', m.id is null, 'map', m.steps, 'map_id', m.id);
end
$$;
