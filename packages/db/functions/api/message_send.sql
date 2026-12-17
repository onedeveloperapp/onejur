-- A person of the firm writes to a client in a conversation (parity AT-013, AT-020), at aal2, and the message is reserved
-- in the outbox (queued) and sent by the worker (msg.send), never twice. OneJur's answer that waited for "Enviar", sent
-- as it was written, is approved: it goes as OneJur's, with who approved it, and the conversation stays with OneJur.
-- Anything else a person writes is theirs and takes the conversation, a text written over OneJur's answer included.
-- Free text goes only inside the 24 hours after the client last wrote (the vendor's window), decided here. SAIR stops
-- what OneJur writes on its own, never a person's answer. Returns the message.
create or replace function api.message_send(p_conversation uuid, p_body text) returns uuid
language plpgsql volatile security definer set search_path = ''
as $$
declare
  firm uuid := private.firm();
  c msg.conversations;
  n msg.numbers;
  v_body text := btrim(coalesce(p_body, ''));
  v_approves boolean;
  v_id uuid;
begin
  if auth.uid() is null or firm is null or not private.aal_ok() then
    raise exception 'no_firm' using errcode = '42501';
  end if;
  if current_setting('app.visit', true) = 'on' then
    raise exception 'not_in_visit' using errcode = '42501';
  end if;
  if char_length(v_body) not between 1 and 4096 then
    raise exception 'message_invalid' using errcode = '22023';
  end if;
  select * into c from msg.conversations x where x.id = p_conversation and x.org_id = firm for update;
  if not found then
    raise exception 'conversation_not_found' using errcode = 'P0002';
  end if;
  select * into n from msg.numbers x where x.id = c.number_id;
  if n.state <> 'active' then
    raise exception 'number_disconnected' using errcode = '22023';
  end if;
  if c.last_inbound_at is null or c.last_inbound_at < now() - interval '24 hours' then
    raise exception 'window_closed' using errcode = '22023';
  end if;
  -- OneJur's own answer, sent as it was written (spaces at its ends aside), while the conversation is OneJur's.
  v_approves := c.holder = 'onejur' and exists (select 1 from msg.conversation_flow w where w.conversation_id = c.id
                                                and w.draft is not null and btrim(w.draft) = v_body);
  if v_approves then
    insert into msg.messages (org_id, conversation_id, number_id, direction, kind, body, state, author, approved_by)
    values (firm, c.id, n.id, 'out', 'text', v_body, 'queued', 'onejur', auth.uid())
    returning id into v_id;
    update msg.conversations
    set last_message_at = now(), last_preview = left(v_body, 200), last_direction = 'out', unread = 0, updated_at = now()
    where id = c.id;
  else
    insert into msg.messages (org_id, conversation_id, number_id, direction, kind, body, state, sent_by, author)
    values (firm, c.id, n.id, 'out', 'text', v_body, 'queued', auth.uid(), 'person')
    returning id into v_id;
    update msg.conversations
    set holder = 'person', held_by = auth.uid(), last_message_at = now(), last_preview = left(v_body, 200),
        last_direction = 'out', unread = 0, updated_at = now()
    where id = c.id;
    if c.holder is distinct from 'person' or c.held_by is distinct from auth.uid() then
      perform private.record_event('conversation', c.id::text, firm, 'conversation.taken');
    end if;
  end if;
  perform private.flow_person(c.id);
  perform private.enqueue('msg.send', v_id::text, firm, '{}'::jsonb, now());
  return v_id;
end
$$;
