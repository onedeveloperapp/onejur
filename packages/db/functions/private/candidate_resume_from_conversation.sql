-- A PDF or a Word document the person sent in the WhatsApp conversation becomes the résumé of their candidacy (parity
-- TR-072; ONE's 0335): the attendance, when an inbound message with a file of the conversation arrives, calls this in
-- its transaction with the firm and the message. The candidate of that conversation (or of its number) on an open
-- vacancy, with no résumé yet, gets it: the worker copies its bytes into a file of the hiring, so the résumé follows the
-- hiring's rules and never the conversation's, and joins the copy whose hash is the original's
-- (work.resume_from_conversation, keyed by the candidate). Answers the code: copying, not_candidate, already_has,
-- not_a_resume (no PDF nor Word document, or larger than a résumé), not_ready (the file is not kept yet: called again
-- once it is).
create or replace function private.candidate_resume_from_conversation(p_org uuid, p_message uuid) returns text
language plpgsql volatile security definer set search_path = ''
as $$
declare
  m msg.messages;
  conv msg.conversations;
  f docs.files;
  r ref.file_purposes;
  c work.candidates;
begin
  select * into m from msg.messages x where x.id = p_message and x.org_id = p_org;
  if not found or m.direction <> 'in' or m.media_file_id is null then
    return 'not_a_resume';
  end if;
  select * into conv from msg.conversations x where x.id = m.conversation_id;
  select * into c from work.candidates x
  where x.org_id = p_org and (x.conversation_id = conv.id or x.phone = conv.wa_id)
    and exists (select 1 from work.vacancies v where v.id = x.vacancy_id and v.status = 'open')
  order by (x.resume_file_id is null) desc, x.created_at desc
  limit 1
  for update;
  if not found then
    return 'not_candidate';
  end if;
  if c.resume_file_id is not null then
    return 'already_has';
  end if;
  select * into f from docs.files x where x.id = m.media_file_id;
  select * into r from ref.file_purposes x where x.purpose = 'hiring';
  if f.state = 'reserved' then
    return 'not_ready';
  end if;
  if f.state <> 'stored' or not f.mime = any (r.mimes) or f.bytes > r.max_bytes then
    return 'not_a_resume';
  end if;
  perform private.enqueue('work.resume_from_conversation', c.id::text, p_org, jsonb_build_object('file', f.id), now());
  return 'copying';
end
$$;
