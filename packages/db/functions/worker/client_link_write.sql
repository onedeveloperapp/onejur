-- The client's links of a case written on the WhatsApp (msg.client_link; parity AT-047), in one transaction: each one
-- checked as owed again, made for its party, kept as sent on the WhatsApp, and written as OneJur's message with its
-- address in the person's conversation, sent through the outbox. Returns how many went.
create or replace function worker.client_link_write(p_case uuid, p_items jsonb, p_origin text) returns int
language plpgsql volatile security definer set search_path = ''
as $$
declare
  c cases.cases;
  i jsonb;
  o record;
  v_conv msg.conversations;
  v_link uuid;
  v_token text;
  v_access uuid;
  v_expires timestamptz;
  v_body text;
  v_message uuid;
  v_sent int := 0;
begin
  select * into c from cases.cases x where x.id = p_case;
  if not found or nullif(p_origin, '') is null then
    return 0;
  end if;
  for i in select * from jsonb_array_elements(coalesce(p_items, '[]'::jsonb)) loop
    select * into o from private.links_owed(p_case) x where x.party_id::text = i ->> 'party_id';
    if not found or char_length(btrim(coalesce(i ->> 'body', ''))) not between 1 and 1000 then
      continue;
    end if;
    select * into v_conv from msg.conversations x where x.id = o.conversation_id for update;
    v_link := gen_random_uuid();
    v_expires := now() + make_interval(days => least(greatest(coalesce(((select private.knobs()) ->> 'client_link_days')::int, 30), 1), 90));
    v_token := private.access_link_create('client', c.org_id, 'client_link', v_link::text, v_expires);
    select l.id into v_access from core.access_links l where l.token_hash = sha256(convert_to(v_token, 'UTF8'));
    insert into cases.client_link_state (id, org_id, case_id, party_id, access_link_id, expires_at, sent_at, sent_how)
    values (v_link, c.org_id, c.id, o.party_id, v_access, v_expires, now(), 'whatsapp');
    perform private.record_event('case', c.id::text, c.org_id, 'case.link_made', jsonb_build_object('link', v_link));
    perform private.record_event('case', c.id::text, c.org_id, 'case.link_sent',
      jsonb_build_object('link', v_link, 'how', 'whatsapp'));
    perform private.record_work('cases.client_link_sent', c.org_id, c.id, 'case', c.id::text);
    v_body := btrim(i ->> 'body') || ' ' || rtrim(p_origin, '/') || '/c/' || v_token;
    -- A notice: the link goes when it comes due, and answers nobody (AT-052).
    insert into msg.messages (org_id, conversation_id, number_id, direction, kind, body, state, author, reply)
    values (c.org_id, v_conv.id, v_conv.number_id, 'out', 'text', left(v_body, 4096), 'queued', 'onejur', false)
    returning id into v_message;
    update msg.conversations
    set last_message_at = now(), last_preview = left(v_body, 200), last_direction = 'out', updated_at = now()
    where id = v_conv.id;
    perform private.enqueue('msg.send', v_message::text, c.org_id, '{}'::jsonb, now());
    perform private.record_event('conversation', v_conv.id::text, c.org_id, 'conversation.link_sent',
      jsonb_build_object('number', c.number));
    -- Then the first document the case asks, here in the conversation too (AT-040).
    perform private.enqueue('msg.paper_ask', v_conv.id::text, c.org_id, '{}'::jsonb, now() + interval '20 seconds');
    v_sent := v_sent + 1;
  end loop;
  return v_sent;
end
$$;
