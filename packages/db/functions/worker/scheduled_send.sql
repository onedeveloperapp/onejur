-- A message for later at its instant (msg.send_scheduled; parity AT-050): sent as a message by hand would be at that
-- moment (the outbox, msg.send, the conversation becoming its author's), or kept as not sent, with why, for its author
-- to see: the author left the firm, the number is disconnected, the 24-hour window closed, or the person asked to stop.
-- Once. Returns what came of it.
create or replace function worker.scheduled_send(p_id uuid) returns text
language plpgsql volatile security definer set search_path = ''
as $$
declare
  s msg.scheduled_messages;
  c msg.conversations;
  n msg.numbers;
  v_code text;
  v_message uuid;
begin
  select * into s from msg.scheduled_messages x where x.id = p_id for update;
  if not found or s.status <> 'waiting' then
    return 'none';
  end if;
  if s.send_at > now() + interval '5 seconds' then
    return 'early';
  end if;
  select * into c from msg.conversations x where x.id = s.conversation_id for update;
  select * into n from msg.numbers x where x.id = c.number_id;
  v_code := case
    when s.author is null or not exists (select 1 from core.memberships m where m.user_id = s.author
                                          and m.org_id = s.org_id) then 'author_left'
    when n.state is distinct from 'active' then 'number_disconnected'
    when c.last_inbound_at is null or c.last_inbound_at < now() - interval '24 hours' then 'window_closed'
    when exists (select 1 from msg.stops x where x.org_id = c.org_id and x.wa_id = c.wa_id) then 'stopped'
  end;
  if v_code is not null then
    update msg.scheduled_messages set status = 'failed', code = v_code, done_at = now() where id = s.id;
    if s.author is not null and v_code <> 'author_left' then
      perform private.attention_open('msg.scheduled_failed', s.org_id, 'scheduled_message', s.id::text,
        p_for_user => s.author, p_detail => jsonb_build_object('code', v_code, 'conversation', s.conversation_id));
    end if;
    return v_code;
  end if;
  insert into msg.messages (org_id, conversation_id, number_id, direction, kind, body, state, sent_by, author)
  values (s.org_id, c.id, n.id, 'out', 'text', s.body, 'queued', s.author, 'person')
  returning id into v_message;
  update msg.conversations
  set holder = 'person', held_by = s.author, last_message_at = now(), last_preview = left(s.body, 200),
      last_direction = 'out', updated_at = now()
  where id = c.id;
  perform private.flow_person(c.id);
  perform private.enqueue('msg.send', v_message::text, s.org_id, '{}'::jsonb, now());
  update msg.scheduled_messages set status = 'sent', message_id = v_message, done_at = now() where id = s.id;
  return 'sent';
end
$$;
