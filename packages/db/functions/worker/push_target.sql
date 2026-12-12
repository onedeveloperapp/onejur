-- What a browser's notice says and to which devices (msg.push; parity AT-054): for a line of the bell, its words' key
-- and values and where it opens; for a client's message, the conversation's name and the message's start, and the
-- conversation it opens; the devices of the person it is for, at most fifty. Null when nothing is owed any more: the
-- line was read, or the conversation is no longer theirs.
create or replace function worker.push_target(p_key text) returns jsonb
language plpgsql stable security definer set search_path = ''
as $$
declare
  v_user uuid;
  v_out jsonb;
begin
  if p_key like 'n:%' then
    select n.user_id, jsonb_build_object('kind', 'notice', 'message_key', n.message_key, 'params', n.params,
                                         'href', coalesce(n.link, '/inicio'), 'tag', 'n' || n.id)
      into v_user, v_out
    from msg.notifications n where n.id = nullif(substr(p_key, 3), '')::bigint and n.read_at is null;
  elsif p_key like 'm:%' then
    select c.held_by, jsonb_build_object('kind', 'message',
                                         'name', coalesce(p.full_name, k.saved_name, c.profile_name, c.wa_id),
                                         'body', left(coalesce(m.body, '[' || m.kind || ']'), 200),
                                         'href', '/atendimento?c=' || c.id, 'tag', 'c' || c.id)
      into v_user, v_out
    from msg.messages m
    join msg.conversations c on c.id = m.conversation_id
    left join core.people p on p.id = c.person_id
    left join msg.contacts k on k.number_id = c.number_id and k.wa_id = c.wa_id
    where m.id = nullif(substr(p_key, 3), '')::uuid and c.holder = 'person';
  end if;
  if v_user is null then
    return null;
  end if;
  return v_out || jsonb_build_object('devices', coalesce((
    select jsonb_agg(jsonb_build_object('id', d.id, 'endpoint', d.endpoint, 'p256dh', d.p256dh, 'auth', d.auth))
    from (select * from core.push_devices d where d.user_id = v_user order by d.created_at desc limit 50) d), '[]'::jsonb));
end
$$;
