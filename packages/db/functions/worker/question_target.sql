-- What OneJur asks in a conversation about the client's account (msg.question; parity AT-043): the client's first name,
-- the question it asked last and whether it is still open, the next one owed with how many are left, whether something
-- else holds the conversation (a document asked or the check of the client's data), and whether it may be written.
create or replace function worker.question_target(p_conversation uuid) returns jsonb
language sql stable security definer set search_path = ''
as $$
  select jsonb_build_object(
    'org_id', c.org_id,
    'first_name', (select split_part(btrim(p.full_name), ' ', 1) from core.people p where p.id = c.person_id),
    'asked', w.question_asked,
    'asked_open', exists (select 1 from private.questions_owed(c.id) o where o.answer_id = w.question_asked),
    'next', (select jsonb_build_object('answer_id', o.answer_id, 'question', o.question)
             from private.questions_owed(c.id) o limit 1),
    'left', (select count(*) from private.questions_owed(c.id)),
    'busy', w.paper_asked is not null or w.chat_step is not null,
    'can_write', c.holder <> 'person' and c.last_inbound_at > now() - interval '24 hours'
                 and not exists (select 1 from msg.stops s where s.org_id = c.org_id and s.wa_id = c.wa_id))
  from msg.conversations c
  left join msg.conversation_flow w on w.conversation_id = c.id
  where c.id = p_conversation
$$;
