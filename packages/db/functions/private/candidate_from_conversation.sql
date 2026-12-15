-- Who wrote on WhatsApp about an open vacancy goes to its selection, never to the funnel of clients (parity TR-072;
-- the owner, 2026-12-03): the attendance's turn, which read the conversation and named the vacancy, calls this in its
-- transaction with the firm, the conversation and the name the person gave (or none, and the conversation's profile
-- name stands). The candidate enters the first column with the conversation's number, once per number and vacancy;
-- with no résumé yet, the next PDF or Word document the same number sends becomes it
-- (private.candidate_resume_from_conversation). On the record and on the candidate's history as the system's.
-- Answers {ok, code: added | already_applied | vacancy_not_open | name_invalid, candidate}.
create or replace function private.candidate_from_conversation(
  p_org uuid,
  p_conversation uuid,
  p_vacancy uuid,
  p_name text default null
) returns jsonb
language plpgsql volatile security definer set search_path = ''
as $$
declare
  v work.vacancies;
  conv msg.conversations;
  v_name text;
  v_phone text;
  existing uuid;
  made uuid;
  v_file uuid;
begin
  select * into v from work.vacancies x where x.id = p_vacancy and x.org_id = p_org for update;
  if not found or v.status <> 'open' then
    return jsonb_build_object('ok', false, 'code', 'vacancy_not_open');
  end if;
  select * into conv from msg.conversations x where x.id = p_conversation and x.org_id = p_org;
  if not found then
    return jsonb_build_object('ok', false, 'code', 'conversation_not_found');
  end if;
  v_name := nullif(btrim(regexp_replace(coalesce(nullif(btrim(p_name), ''), conv.profile_name, ''), '\s+', ' ', 'g')), '');
  v_phone := conv.wa_id;
  if v_name is null or char_length(v_name) not between 2 and 120 or v_name ~ '[[:cntrl:]]' then
    return jsonb_build_object('ok', false, 'code', 'name_invalid');
  end if;
  select c.id into existing from work.candidates c
  where c.vacancy_id = v.id and (c.conversation_id = conv.id or c.phone = v_phone)
  limit 1;
  if existing is not null then
    return jsonb_build_object('ok', true, 'code', 'already_applied', 'candidate', existing);
  end if;
  insert into work.candidates (org_id, vacancy_id, name, phone, source, conversation_id)
  values (v.org_id, v.id, v_name, case when v_phone ~ '^[0-9]{10,15}$' then v_phone end, 'whatsapp', conv.id)
  returning id into made;
  perform private.record_event('candidate', made::text, v.org_id, 'candidate.applied',
    jsonb_build_object('source', 'whatsapp'));
  perform private.record_audit('work.candidate_added', v.org_id, 'candidate', made::text,
    jsonb_build_object('source', 'whatsapp'));
  perform private.record_work('work.candidate_from_conversation', v.org_id, null, 'candidate', made::text);
  -- A résumé the same conversation brought in the day before (sent with the message that named the vacancy) is
  -- copied now, as one sent after.
  select f.id into v_file from msg.messages m
  join docs.files f on f.id = m.media_file_id and f.state = 'stored'
  join ref.file_purposes r on r.purpose = 'hiring'
  where m.conversation_id = conv.id and m.direction = 'in' and m.created_at >= now() - interval '1 day'
    and f.mime = any (r.mimes) and f.bytes <= r.max_bytes
  order by m.created_at desc
  limit 1;
  if v_file is not null then
    perform private.enqueue('work.resume_from_conversation', made::text, v.org_id, jsonb_build_object('file', v_file), now());
  end if;
  perform private.vacancy_attention_sync(v.id);
  return jsonb_build_object('ok', true, 'code', 'added', 'candidate', made);
end
$$;
