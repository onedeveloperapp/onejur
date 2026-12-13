-- OneJur's words about a meeting written to the outbox (parity AT-032), inside the 24 hours the client's last message
-- opened: they are no process notice, so nothing goes outside them (D55). A reminder that cannot go is recorded as not
-- sent; an offer or a word after the meeting that cannot go calls a person, with p_fallback as why. Returns sent or
-- not_sent.
create or replace function worker.meeting_word_write(p_meeting uuid, p_what text, p_body text, p_fallback text)
returns text
language plpgsql volatile security definer set search_path = ''
as $$
declare
  m work.client_meetings;
  c msg.conversations;
  v_body text := btrim(coalesce(p_body, ''));
  v_message uuid;
begin
  select * into m from work.client_meetings x where x.id = p_meeting for update;
  if not found then
    return 'not_sent';
  end if;
  select * into c from msg.conversations x where x.id = m.conversation_id for update;
  if p_what = 'reminder' and (m.status <> 'scheduled' or m.reminded_at is not null) then
    return 'not_sent';
  end if;
  if char_length(v_body) between 1 and 4096 and c.last_inbound_at > now() - interval '24 hours'
     and not exists (select 1 from msg.stops s where s.org_id = c.org_id and s.wa_id = c.wa_id)
     and exists (select 1 from msg.numbers n where n.id = c.number_id and n.state = 'active') then
    -- A reminder is a notice and answers nobody; the other words answer the client (AT-052).
    insert into msg.messages (org_id, conversation_id, number_id, direction, kind, body, state, author, reply)
    values (c.org_id, c.id, c.number_id, 'out', 'text', v_body, 'queued', 'onejur', p_what <> 'reminder')
    returning id into v_message;
    update msg.conversations
    set last_message_at = now(), last_preview = left(v_body, 200), last_direction = 'out', updated_at = now()
    where id = c.id;
    perform private.enqueue('msg.send', v_message::text, c.org_id, '{}'::jsonb, now());
    if p_what = 'reminder' then
      update work.client_meetings set reminded_at = now(), reminder = 'sent', updated_at = now() where id = m.id;
    end if;
    return 'sent';
  end if;
  if p_what = 'reminder' then
    update work.client_meetings set reminded_at = now(), reminder = 'not_sent', updated_at = now() where id = m.id;
  elsif nullif(btrim(coalesce(p_fallback, '')), '') is not null then
    perform private.record_event('conversation', c.id::text, c.org_id, 'conversation.called',
      jsonb_build_object('reason', left(btrim(p_fallback), 300)));
    insert into msg.conversation_flow (conversation_id, org_id, waits_team_since, waits_reason)
    values (c.id, c.org_id, now(), left(btrim(p_fallback), 300))
    on conflict (conversation_id) do update
    set waits_team_since = coalesce(msg.conversation_flow.waits_team_since, now()), waits_reason = excluded.waits_reason,
        updated_at = now();
  end if;
  return 'not_sent';
end
$$;
