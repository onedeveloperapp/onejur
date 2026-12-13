-- OneJur's question about the client's account written in the conversation (msg.question; parity AT-043): the message
-- to the outbox, and the question kept as the one the client's next text answers (or none, after the last). Written
-- only where the conversation still may be, nothing else holds it, and the question is still owed by this client.
create or replace function worker.question_write(p_conversation uuid, p_body text, p_answer uuid) returns boolean
language plpgsql volatile security definer set search_path = ''
as $$
declare
  c msg.conversations;
  v_body text := btrim(coalesce(p_body, ''));
  v_message uuid;
begin
  select * into c from msg.conversations x where x.id = p_conversation for update;
  if not found or c.holder = 'person' or c.last_inbound_at <= now() - interval '24 hours'
     or exists (select 1 from msg.stops s where s.org_id = c.org_id and s.wa_id = c.wa_id)
     or exists (select 1 from msg.conversation_flow w where w.conversation_id = c.id
                and (w.paper_asked is not null or w.chat_step is not null))
     or char_length(v_body) not between 1 and 4096 then
    return false;
  end if;
  if p_answer is not null and not exists (select 1 from private.questions_owed(c.id) o where o.answer_id = p_answer) then
    return false;
  end if;
  insert into msg.messages (org_id, conversation_id, number_id, direction, kind, body, state, author)
  values (c.org_id, c.id, c.number_id, 'out', 'text', v_body, 'queued', 'onejur')
  returning id into v_message;
  update msg.conversations
  set last_message_at = now(), last_preview = left(v_body, 200), last_direction = 'out', updated_at = now()
  where id = c.id;
  insert into msg.conversation_flow (conversation_id, org_id, question_asked, question_asked_at)
  values (c.id, c.org_id, p_answer, case when p_answer is not null then now() end)
  on conflict (conversation_id) do update
  set question_asked = excluded.question_asked, question_asked_at = excluded.question_asked_at, updated_at = now();
  perform private.enqueue('msg.send', v_message::text, c.org_id, '{}'::jsonb, now());
  return true;
end
$$;
