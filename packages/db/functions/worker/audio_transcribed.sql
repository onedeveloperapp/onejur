-- An audio a client sent, heard or not (msg.transcribe_audio; the user, 2026-12-16): its transcript kept on the
-- message, or the failure with its code in the worker's log. An audio that answers the question OneJur asked about the
-- account has its transcript kept as the answer (private.question_said, AT-043), and one not heard has the question
-- asked again, to be answered in words; otherwise OneJur's turn in the conversation comes now, so what waited for the
-- audio goes on (private.turn_due: only where OneJur holds the conversation).
create or replace function worker.audio_transcribed(p_message uuid, p_outcome text, p_text text) returns void
language plpgsql volatile security definer set search_path = ''
as $$
declare
  m msg.messages;
  c msg.conversations;
  v_text text := case when p_outcome = 'ready' then nullif(left(btrim(coalesce(p_text, '')), 8000), '') end;
begin
  if p_outcome not in ('ready', 'failed') then
    raise exception 'outcome_invalid' using errcode = '22023';
  end if;
  select * into m from msg.messages x where x.id = p_message and x.transcript_state = 'waiting' for update;
  if not found then
    return;
  end if;
  update msg.messages
  set transcript = v_text, transcript_state = case when v_text is not null then 'ready' else 'failed' end,
      updated_at = now()
  where id = m.id;
  select * into c from msg.conversations x where x.id = m.conversation_id;
  if c.holder <> 'person' and exists (select 1 from msg.conversation_flow w
                                      join private.questions_owed(c.id) o on o.answer_id = w.question_asked
                                      where w.conversation_id = c.id) then
    if v_text is not null and private.question_said(c.id, m.id, v_text) then
      return;
    end if;
    perform private.enqueue('msg.question', c.id::text, c.org_id, jsonb_build_object('again', true),
                            now() + interval '3 seconds');
    return;
  end if;
  perform private.turn_due(m.conversation_id);
end
$$;
