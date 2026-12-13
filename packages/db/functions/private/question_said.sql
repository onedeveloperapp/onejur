-- The client answers in the conversation the question OneJur asked about their account (parity AT-043, CA-032): a
-- text, while OneJur holds the conversation and the question is still owed by this client, kept as the client's answer
-- with the WhatsApp and the message that answered, as an answer on the link would be (the round complete has the order
-- of the facts written again). OneJur then asks the next. Returns whether the text was that, so the turn does not
-- answer it.
create or replace function private.question_said(p_conversation uuid, p_message uuid, p_body text) returns boolean
language plpgsql volatile security definer set search_path = ''
as $$
declare
  c msg.conversations;
  v_asked uuid;
  o record;
  v_text text := btrim(coalesce(p_body, ''));
  v_actor text := current_setting('app.actor', true);
begin
  if char_length(v_text) not between 1 and 4000 then
    return false;
  end if;
  select * into c from msg.conversations x where x.id = p_conversation;
  if not found or c.holder = 'person' then
    return false;
  end if;
  select w.question_asked into v_asked from msg.conversation_flow w where w.conversation_id = p_conversation;
  if v_asked is null then
    return false;
  end if;
  select * into o from private.questions_owed(p_conversation) q where q.answer_id = v_asked;
  if not found then
    return false;
  end if;
  perform set_config('app.actor', 'client', true);
  perform private.answer_given(o.case_id, o.answer_id, v_text, 'client');
  update cases.answers set channel = 'whatsapp', message_id = p_message where id = o.answer_id;
  perform private.record_audit('cases.question_answered', c.org_id, 'case', o.case_id::text,
                               jsonb_build_object('by', 'client', 'channel', 'whatsapp'));
  perform set_config('app.actor', coalesce(v_actor, ''), true);
  update msg.conversation_flow set question_asked = null, question_asked_at = null, updated_at = now()
  where conversation_id = p_conversation;
  perform private.enqueue('msg.question', p_conversation::text, c.org_id, jsonb_build_object('answered', o.answer_id),
                          now() + interval '2 seconds');
  return true;
end
$$;
