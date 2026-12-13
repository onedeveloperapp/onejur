-- The signing links of a case written on the WhatsApp (msg.signature_link; parity AT-041), in one transaction: each
-- checked as owed again, written as OneJur's message in the signer's conversation, sent through the outbox, and kept
-- as told, once. Returns how many went.
create or replace function worker.signature_link_write(p_case uuid, p_items jsonb) returns int
language plpgsql volatile security definer set search_path = ''
as $$
declare
  i jsonb;
  o record;
  v_conv msg.conversations;
  v_body text;
  v_message uuid;
  v_sent int := 0;
begin
  for i in select * from jsonb_array_elements(coalesce(p_items, '[]'::jsonb)) loop
    select * into o from private.signature_links_owed(p_case) x
    where x.envelope_id::text = i ->> 'envelope_id' and x.party_id::text = i ->> 'party_id';
    v_body := btrim(coalesce(i ->> 'body', ''));
    if not found or char_length(v_body) not between 1 and 4096 or position(o.url in v_body) = 0 then
      continue;
    end if;
    select * into v_conv from msg.conversations x where x.id = o.conversation_id for update;
    -- A notice: the signing link goes when it comes due, and answers nobody (AT-052).
    insert into msg.messages (org_id, conversation_id, number_id, direction, kind, body, state, author, reply)
    values (v_conv.org_id, v_conv.id, v_conv.number_id, 'out', 'text', v_body, 'queued', 'onejur', false)
    returning id into v_message;
    update msg.conversations
    set last_message_at = now(), last_preview = left(v_body, 200), last_direction = 'out', updated_at = now()
    where id = v_conv.id;
    insert into msg.signature_tells (envelope_id, party_id, org_id, message_id)
    values (o.envelope_id, o.party_id, v_conv.org_id, v_message);
    perform private.enqueue('msg.send', v_message::text, v_conv.org_id, '{}'::jsonb, now());
    perform private.record_event('conversation', v_conv.id::text, v_conv.org_id, 'conversation.signature_sent',
      jsonb_build_object('number', (select k.number from cases.cases k where k.id = p_case)));
    v_sent := v_sent + 1;
  end loop;
  return v_sent;
end
$$;
