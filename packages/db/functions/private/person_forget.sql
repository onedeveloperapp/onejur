-- What erasing a person's data does (parity CA-098; D10), for api.person_erase, which asks first who may and when, and
-- for private.erasure_replay, which does it again in a copy restored from before it (docs/PLANO.md 4.8). The name and
-- the CPF stay, which the firm's obligations ask for; the rest of the record goes; the person's documents and the
-- client's account go with their files (removed from storage by the worker) and what the AI read of them; in the
-- person's conversations the texts, the media, the names and what the AI answered go, and the dates and counts stay;
-- the outputs of the AI about the person's cases and conversations go; the Funil's cards keep no word of theirs
-- (MK-A12). Returns the counts. Never exposed.
create or replace function private.person_forget(p_firm uuid, p_person uuid, p_by uuid) returns jsonb
language plpgsql volatile security definer set search_path = ''
as $$
declare
  firm uuid := p_firm;
  v_cases uuid[];
  v_parties uuid[];
  v_convs uuid[];
  v_files int := 0;
  v_counts jsonb;
begin
  select coalesce(array_agg(x.id), '{}'), coalesce(array_agg(distinct x.case_id), '{}') into v_parties, v_cases
  from cases.parties x where x.person_id = p_person;
  select coalesce(array_agg(c.id), '{}') into v_convs from msg.conversations c where c.person_id = p_person and c.org_id = firm;

  v_counts := jsonb_build_object(
    'cases', cardinality(v_cases),
    'documents', (select count(*) from docs.case_documents d where d.party_id = any (v_parties)),
    'accounts', (select count(*) from cases.accounts a where a.case_id = any (v_cases)
                 and (a.party_id = any (v_parties) or a.party_id is null)),
    'conversations', cardinality(v_convs),
    'messages', (select count(*) from msg.messages m where m.conversation_id = any (v_convs)),
    -- The account the person receives their money in (FI-066); the values of their parts stay.
    'money_accounts', private.finance_person_erase(p_person));

  -- The files: the person's documents, the client's account in audio, the media of the conversations.
  with gone as (
    select f.id, f.bucket, f.path from docs.files f
    where f.org_id = firm and f.id in (
      select d.file_id from docs.case_documents d where d.party_id = any (v_parties)
      union select a.file_id from cases.accounts a where a.case_id = any (v_cases) and a.file_id is not null
        and (a.party_id = any (v_parties) or a.party_id is null)
      union select m.media_file_id from msg.messages m where m.conversation_id = any (v_convs) and m.media_file_id is not null)
  ), queued as (
    select private.enqueue('ops.storage_remove', g.bucket || ':' || g.path, null,
                           jsonb_build_object('bucket', g.bucket, 'path', g.path)) from gone g
  )
  select count(*) into v_files from queued;
  perform set_config('app.erasure', 'on', true);
  delete from docs.files f where f.org_id = firm and f.id in (
    select d.file_id from docs.case_documents d where d.party_id = any (v_parties)
    union select a.file_id from cases.accounts a where a.case_id = any (v_cases) and a.file_id is not null
      and (a.party_id = any (v_parties) or a.party_id is null)
    union select m.media_file_id from msg.messages m where m.conversation_id = any (v_convs) and m.media_file_id is not null);

  -- The client's account, its answers and the order of its facts.
  delete from cases.accounts a where a.case_id = any (v_cases) and (a.party_id = any (v_parties) or a.party_id is null);
  delete from cases.answers n where n.case_id = any (v_cases);
  update cases.account_order o
  set chronology = null, missing = '{}', questions = '[]'::jsonb, opponent = null, place = null, client_answer = null,
      client_note = null, firm_note = null, updated_at = now()
  where o.case_id = any (v_cases);
  update cases.cases c set note = null, updated_at = now() where c.id = any (v_cases) and c.note is not null;

  -- The conversations: their texts, media and names; the dates and counts stay.
  update msg.messages m set body = null, media = null where m.conversation_id = any (v_convs);
  update msg.notes n set body = 'Apagado a pedido da pessoa.' where n.conversation_id = any (v_convs);
  update msg.conversation_flow w
  set draft = null, draft_at = null, draft_why = null, area_intake = null, chat_step = null, question_asked = null,
      question_asked_at = null, referred_by = null,
      waits_reason = case when w.waits_reason is not null then 'Apagado a pedido da pessoa.' end
  where w.conversation_id = any (v_convs);
  -- What the team asked the AI to suggest, the messages left for later (those waiting never go), and the person's
  -- answer about the firm's broadcasts with the question it answered (D35).
  delete from msg.suggestions s where s.conversation_id = any (v_convs);
  update msg.scheduled_messages s
  set body = 'Apagado a pedido da pessoa.',
      status = case when s.status = 'waiting' then 'cancelled' else s.status end,
      done_at = case when s.status = 'waiting' then now() else s.done_at end
  where s.conversation_id = any (v_convs);
  delete from msg.authorizations a
  where a.org_id = firm and (a.person_id = p_person
    or a.wa_id in (select c.wa_id from msg.conversations c where c.id = any (v_convs)));
  delete from msg.contacts k using msg.conversations c
  where c.id = any (v_convs) and k.number_id = c.number_id and k.wa_id = c.wa_id;
  update msg.conversations c set profile_name = null, last_preview = null, updated_at = now() where c.id = any (v_convs);

  -- The Funil's cards of the person and of their conversations keep no name of theirs (MK-A12): what OneJur read in
  -- their words goes from the card and from its timeline, and so does the name of who they said referred them
  -- (MK-033); the stages, the origin, the dates and the counts stay.
  update mkt.funnel_cards f
  set moved_excerpt = null, suggested_excerpt = null,
      origin_detail = case when f.origin = 'referral' then null else f.origin_detail end, updated_at = now()
  where f.org_id = firm and (f.person_id = p_person or f.conversation_id = any (v_convs))
    and (f.moved_excerpt is not null or f.suggested_excerpt is not null
         or (f.origin = 'referral' and f.origin_detail is not null));
  update ops.entity_events e set detail = e.detail - 'excerpt'
  where e.org_id = firm and e.entity_type = 'funnel_card' and e.detail ? 'excerpt'
    and e.entity_id in (select f.id::text from mkt.funnel_cards f
                        where f.org_id = firm and (f.person_id = p_person or f.conversation_id = any (v_convs)));

  -- What the AI answered about the person's cases, conversations and cards of the Funil.
  update ai.runs r set output = null, output_until = null
  where r.org_id = firm and r.output is not null
    and (r.case_id = any (v_cases) or (r.subject_type = 'conversation' and r.subject_id = any (v_convs::text[]))
         or (r.subject_type = 'case' and r.subject_id = any (v_cases::text[]))
         or (r.subject_type = 'funnel_card' and r.subject_id in (
               select f.id::text from mkt.funnel_cards f
               where f.org_id = firm and (f.person_id = p_person or f.conversation_id = any (v_convs)))));
  update ai.approvals a set final_output = null
  where a.org_id = firm and a.final_output is not null
    and (a.case_id = any (v_cases) or (a.subject_type = 'conversation' and a.subject_id = any (v_convs::text[])));

  -- The record keeps the name and the CPF.
  update core.people
  set birth_date = null, nationality = null, marital_status = null, profession = null, email = null, phone = null,
      postal_code = null, street = null, address_number = null, complement = null, district = null, city = null,
      uf = null, read = '{}'::jsonb, erased_at = now(), erased_by = p_by, updated_at = now()
  where id = p_person and org_id = firm;
  perform set_config('app.erasure', 'off', true);

  return v_counts || jsonb_build_object('files', v_files);
end
$$;
