-- A media received kept among the firm's files (parity AT-012, AT-034): the message points at it and the file is
-- measured; when OneJur had asked a document in the conversation and the case still owes it, the file joins the case as
-- that document, sent by the client, and is checked as one sent by the link; OneJur then says back what came and asks
-- the next one (msg.paper_ask). A PDF or Word document of a person who applied to an open vacancy in the conversation
-- becomes their résumé (TR-072, private.candidate_resume_from_conversation). An audio the person sent is heard, so
-- OneJur's turn reads what they said (msg.transcribe_audio; the user, 2026-12-16). Returns whether it joined a case.
create or replace function worker.media_stored(p_message uuid, p_file uuid) returns boolean
language plpgsql volatile security definer set search_path = ''
as $$
declare
  m msg.messages;
  w msg.conversation_flow;
  n cases.needs;
  v_party uuid;
  v_doc uuid;
begin
  select * into m from msg.messages x where x.id = p_message for update;
  if not found or m.media_file_id is not null then
    return false;
  end if;
  update docs.files set finished_at = coalesce(finished_at, now()) where id = p_file and org_id = m.org_id;
  perform private.enqueue('docs.file_measure', p_file::text, m.org_id, '{}'::jsonb, now());
  update msg.messages set media_file_id = p_file, media_state = 'stored', updated_at = now() where id = m.id;
  if m.kind = 'audio' and m.direction = 'in' then
    update msg.messages set transcript_state = 'waiting' where id = m.id;
    perform private.enqueue('msg.transcribe_audio', m.id::text, m.org_id, '{}'::jsonb, now());
  end if;
  perform private.candidate_resume_from_conversation(m.org_id, m.id);
  select * into w from msg.conversation_flow x where x.conversation_id = m.conversation_id for update;
  if w.paper_asked is null then
    return false;
  end if;
  select * into n from cases.needs x where x.id = w.paper_asked and x.state in ('owed', 'refused') for update;
  if not found or m.kind not in ('image', 'document') then
    return false;
  end if;
  v_party := coalesce(n.party_id, (select x.id from cases.parties x join msg.conversations c on c.person_id = x.person_id
                                   where c.id = m.conversation_id and x.case_id = n.case_id order by x.position limit 1));
  insert into docs.case_documents (org_id, case_id, party_id, need_id, kind, file_id, source, state, sent_at)
  values (m.org_id, n.case_id, v_party, n.id, n.kind, p_file, 'client', 'checking', now())
  returning id into v_doc;
  perform private.need_sync(n.id);
  -- Sent by the client, on the WhatsApp.
  perform set_config('app.actor', 'client', true);
  perform private.record_audit('docs.case_document_sent', m.org_id, 'case_document', v_doc::text,
    jsonb_build_object('kind', n.kind, 'source', 'client', 'channel', 'whatsapp'));
  perform set_config('app.actor', '', true);
  perform private.record_event('case', n.case_id::text, m.org_id, 'case.document_sent',
    jsonb_build_object('document', v_doc, 'kind', n.kind, 'channel', 'whatsapp'));
  perform private.record_event('conversation', m.conversation_id::text, m.org_id, 'conversation.document_joined',
    jsonb_build_object('number', (select k.number from cases.cases k where k.id = n.case_id), 'kind', n.kind,
                       'name', n.name));
  perform private.enqueue('docs.check_document', v_doc::text, m.org_id, '{}'::jsonb, now());
  perform private.enqueue('cases.state', n.case_id::text, m.org_id);
  update msg.conversation_flow set paper_asked = null, updated_at = now() where conversation_id = m.conversation_id;
  -- What came, and the next one: a moment later, so the files of one turn are said back together.
  perform private.enqueue('msg.paper_ask', m.conversation_id::text, m.org_id, jsonb_build_object('received', n.id),
                          now() + interval '15 seconds');
  return true;
end
$$;
