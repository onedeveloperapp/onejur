-- What OneJur's turn decided, applied in one transaction (msg.turn; parity AT-019 to AT-021, AT-027): the turn read up
-- to the newest message; a new contact whose subject is an area the firm has gets a case opened from the conversation,
-- of that area, for a person registered by their WhatsApp, and the client's link sent in the answer; the answer goes to
-- the outbox, or waits for a person to press "Enviar" (the firm wants it checked, or the rules on advertising flag it);
-- a subject of an area the firm does not serve goes to a colleague the firm registered for it, recorded; who wants to
-- work at the firm in an open vacancy becomes its candidate, never a lead of the funnel (TR-072); the conversation
-- waits for the team, with why; and the subject of an area read, with how its triage ended and who the person said
-- referred the firm, goes to the Funil (F12). Nothing is written when a person of the firm took the conversation in the meantime. Returns what it did.
create or replace function worker.turn_apply(p_conversation uuid, p_result jsonb, p_origin text) returns jsonb
language plpgsql volatile security definer set search_path = ''
as $$
declare
  c msg.conversations;
  v_reply text := nullif(btrim(coalesce(p_result ->> 'reply', '')), '');
  v_team text := nullif(left(btrim(coalesce(p_result ->> 'call_team', '')), 300), '');
  v_area uuid;
  v_module text;
  v_script uuid;
  v_person uuid;
  v_case uuid;
  v_number int;
  v_link uuid := gen_random_uuid();
  v_token text;
  v_access uuid;
  v_expires timestamptz;
  v_name text;
  v_message uuid;
  v_opened boolean := false;
  v_colleague uuid;
  v_law text;
  v_meet jsonb := p_result -> 'meeting';
  v_mid uuid;
  m work.client_meetings;
  v_slot jsonb;
  v_set work.meeting_settings;
  v_vacancy uuid;
  v_applied jsonb;
begin
  select * into c from msg.conversations x where x.id = p_conversation for update;
  if not found or c.holder <> 'onejur' then
    return jsonb_build_object('done', 'not_ours');
  end if;
  -- The check of the client's data holds the conversation while a step waits (AT-042): a turn begun before it began
  -- writes nothing over it.
  if exists (select 1 from msg.conversation_flow w where w.conversation_id = c.id and w.chat_step is not null) then
    return jsonb_build_object('done', 'in_check');
  end if;
  -- So does a question about the client's account still waiting for its answer (AT-043).
  if exists (select 1 from msg.conversation_flow w join private.questions_owed(c.id) o on o.answer_id = w.question_asked
             where w.conversation_id = c.id) then
    return jsonb_build_object('done', 'in_questions');
  end if;
  insert into msg.conversation_flow (conversation_id, org_id, seen_until, turns, last_turn_at, path)
  values (c.id, c.org_id, nullif(p_result ->> 'seen_until', '')::timestamptz, 1, now(), p_result ->> 'path')
  on conflict (conversation_id) do update
  set seen_until = greatest(msg.conversation_flow.seen_until, excluded.seen_until),
      turns = msg.conversation_flow.turns + 1, last_turn_at = now(),
      path = coalesce(excluded.path, msg.conversation_flow.path), updated_at = now();
  -- The triage by an area's script (AT-029): its state as the turn left it, or cleared when it ended.
  if p_result ? 'area_intake' then
    update msg.conversation_flow
    set area_intake = case when jsonb_typeof(p_result -> 'area_intake') = 'object' then p_result -> 'area_intake' end
    where conversation_id = c.id;
  end if;
  -- What the Funil follows (F12; MK-003, MK-009), kept apart from whether OneJur attends it: the area of the firm's own
  -- the turn read as the subject, begun anew (with no end yet) when it is another area or no card of it is open; and
  -- how the subject's triage ended (the firm declined it, the person said "Agora não", a person of the team was called).
  if coalesce(p_result ->> 'subject_area', '') ~ '^[0-9a-f-]{36}$' then
    update msg.conversation_flow w
    set subject_area_id = x.area_id,
        subject_at = case when x.anew then now() else w.subject_at end,
        subject_end = case when x.anew then null else w.subject_end end,
        subject_end_at = case when x.anew then null else w.subject_end_at end
    from (select a.id as area_id,
                 v.subject_area_id is distinct from a.id
                   or not exists (select 1 from mkt.funnel_cards f where f.area_id = a.id and f.conversation_id = c.id
                                    and f.outcome is null) as anew
          from core.firm_areas a
          join msg.conversation_flow v on v.conversation_id = c.id
          where a.id = (p_result ->> 'subject_area')::uuid and a.org_id = c.org_id and a.removed_at is null
            and not exists (select 1 from ref.law_areas l where l.key = a.law_area and l.module_key is not null)) x
    where w.conversation_id = c.id;
  end if;
  if p_result ->> 'subject_end' in ('declined', 'not_now', 'team') then
    update msg.conversation_flow
    set subject_end = p_result ->> 'subject_end', subject_end_at = now()
    where conversation_id = c.id and subject_area_id is not null;
  end if;
  -- Who the person said referred the firm, by name (MK-033): the first said stays, with when; the Funil's card of the
  -- subject opens with it. A name with no letter, or a mark of the masking, names nobody.
  v_name := btrim(left(btrim(regexp_replace(coalesce(p_result ->> 'referred_by', ''), '[[:space:][:cntrl:]]+', ' ', 'g')),
                       120));
  if char_length(v_name) >= 2 and v_name ~ '[[:alpha:]]' and v_name !~ '[][]' then
    update msg.conversation_flow
    set referred_by = v_name, referred_at = now()
    where conversation_id = c.id and referred_by is null;
  end if;
  v_name := null;

  -- A case opened from the conversation (AT-027), for a new contact only.
  begin
    v_area := nullif(p_result #>> '{open_case,area_id}', '')::uuid;
  exception when others then
    v_area := null;
  end;
  if v_area is not null and c.person_id is null then
    select l.module_key into v_module
    from core.firm_areas a left join ref.law_areas l on l.key = a.law_area
    where a.id = v_area and a.org_id = c.org_id and a.removed_at is null;
    if found then
      if v_module is null then
        -- The version of the script the triage followed, when it still belongs to the area; else the latest published.
        select s.id into v_script from core.area_scripts s
        where s.area_id = v_area and s.id = nullif(p_result #>> '{open_case,script_id}', '')::uuid;
        if v_script is null then
          select s.id into v_script from core.area_scripts s
          where s.area_id = v_area and s.status = 'published' order by s.version desc limit 1;
        end if;
      end if;
      v_name := coalesce(nullif(left(btrim(coalesce(p_result #>> '{open_case,name}', '')), 160), ''),
                         nullif(left(btrim(coalesce(c.profile_name, '')), 160), ''), 'Contato ' || right(c.wa_id, 4));
      if char_length(v_name) < 3 then
        v_name := 'Contato ' || right(c.wa_id, 4);
      end if;
      v_person := private.person_take(c.org_id, jsonb_build_object('full_name', v_name,
        'phone', case when c.wa_id ~ '^[0-9]{10,13}$' then c.wa_id end), '{}'::jsonb);
      perform 1 from core.firms f where f.id = c.org_id for update;
      select coalesce(max(k.number), 0) + 1 into v_number from cases.cases k where k.org_id = c.org_id;
      insert into cases.cases (org_id, number, area_id, module_key, area_script_id, case_type, origin, stage, note, is_test)
      values (c.org_id, v_number, v_area, v_module, v_script,
              nullif(left(btrim(coalesce(p_result #>> '{open_case,case_type}', '')), 80), ''),
              -- A conversation that came from an ad opens a case of origin ads (AT-016).
              case when c.ad_referral is not null then 'ads' else 'conversation' end, 'documents',
              nullif(left(btrim(coalesce(p_result #>> '{open_case,summary}', '')), 2000), ''),
              exists (select 1 from core.firm_entitlements e where e.org_id = c.org_id and e.test_since is not null))
      returning id into v_case;
      insert into cases.parties (case_id, org_id, person_id, role) values (v_case, c.org_id, v_person, 'author');
      update core.people set funnel_stage = 'client', funnel_since = now(), updated_at = now()
        where id = v_person and funnel_stage <> 'client';
      perform private.case_needs_write(v_case);
      update msg.conversations set person_id = v_person, updated_at = now() where id = c.id;
      perform private.record_event('case', v_case::text, c.org_id, 'case.opened',
        jsonb_build_object('origin', case when c.ad_referral is not null then 'ads' else 'conversation' end));
      perform private.record_audit('cases.case_opened_by_one', c.org_id, 'case', v_case::text,
        jsonb_build_object('number', v_number,
                           'origin', case when c.ad_referral is not null then 'ads' else 'conversation' end));
      v_opened := true;
      perform private.record_work('cases.opened_from_chat', c.org_id, v_case, 'case', v_case::text);
      -- The firm's POP of a case opened and the firm's work of the area's script, by OneJur (F11, TR-035, TR-036).
      perform private.enqueue('work.pop_on_case_open', v_case::text, c.org_id);
      -- The conversation's thread says it (AT-049).
      perform private.record_event('conversation', c.id::text, c.org_id, 'conversation.case_opened',
        jsonb_build_object('number', v_number));
      -- The client's link, sent in the answer.
      if nullif(p_origin, '') is not null then
        v_expires := now() + make_interval(days => least(greatest(coalesce(((select private.knobs()) ->> 'client_link_days')::int, 30), 1), 90));
        v_token := private.access_link_create('client', c.org_id, 'client_link', v_link::text, v_expires);
        select l.id into v_access from core.access_links l where l.token_hash = sha256(convert_to(v_token, 'UTF8'));
        insert into cases.client_link_state (id, org_id, case_id, party_id, access_link_id, expires_at, sent_at, sent_how)
        select v_link, c.org_id, v_case, x.id, v_access, v_expires, now(), 'whatsapp'
        from cases.parties x where x.case_id = v_case and x.role = 'author' limit 1;
        perform private.record_event('case', v_case::text, c.org_id, 'case.link_made', jsonb_build_object('link', v_link));
        perform private.record_event('case', v_case::text, c.org_id, 'case.link_sent',
          jsonb_build_object('link', v_link, 'how', 'whatsapp'));
        perform private.record_work('cases.client_link_sent', c.org_id, v_case, 'case', v_case::text);
        v_reply := btrim(coalesce(v_reply || ' ', '') || coalesce(p_result ->> 'link_text', '') || ' '
                         || rtrim(p_origin, '/') || '/c/' || v_token);
      end if;
      perform private.enqueue('cases.state', v_case::text, c.org_id);
    end if;
  end if;

  -- A referral to a colleague of an area the firm does not serve (AT-028): recorded only for a colleague of the firm
  -- still on its list, of that area, which the firm still does not serve; the answer with the contact goes out.
  begin
    v_colleague := nullif(p_result #>> '{refer,colleague_id}', '')::uuid;
  exception when others then
    v_colleague := null;
  end;
  v_law := p_result #>> '{refer,law_area}';
  if v_colleague is not null and c.person_id is null
     and exists (select 1 from msg.colleague_areas x join msg.colleagues g on g.id = x.colleague_id
                 where x.colleague_id = v_colleague and x.org_id = c.org_id and x.law_area = v_law and g.removed_at is null)
     and not exists (select 1 from core.firm_areas a where a.org_id = c.org_id and a.removed_at is null
                     and a.law_area = v_law) then
    insert into msg.referrals (org_id, conversation_id, colleague_id, law_area, chosen_by)
    values (c.org_id, c.id, v_colleague, v_law,
            case when p_result #>> '{refer,chosen_by}' in ('city', 'state', 'first') then p_result #>> '{refer,chosen_by}'
                 else 'first' end);
    perform private.record_audit('msg.referred', c.org_id, 'colleague', v_colleague::text,
      jsonb_build_object('law_area', v_law));
    perform private.record_event('conversation', c.id::text, c.org_id, 'conversation.referred',
      jsonb_build_object('law_area', v_law));
    v_opened := true;  -- the referral's answer goes out like a case's opening, never as a draft
  elsif v_colleague is not null then
    -- The colleague left the list or the firm took the area meanwhile: no contact goes, a person continues.
    v_reply := null;
    v_team := coalesce(v_team, nullif(left(btrim(coalesce(p_result #>> '{refer,fallback}', '')), 300), ''));
  end if;

  -- Who wants to work at the firm in an open vacancy (TR-072): its candidate, with the conversation's number, once per
  -- vacancy; a vacancy closed meanwhile sends nothing and calls a person.
  begin
    v_vacancy := nullif(p_result #>> '{candidate,vacancy_id}', '')::uuid;
  exception when others then
    v_vacancy := null;
  end;
  if v_vacancy is not null and c.person_id is null then
    v_applied := private.candidate_from_conversation(c.org_id, c.id, v_vacancy, null);
    if (v_applied ->> 'ok')::boolean is not true then
      v_reply := null;
      v_team := coalesce(v_team, nullif(left(btrim(coalesce(p_result #>> '{candidate,fallback}', '')), 300), ''));
    end if;
  end if;

  -- A meeting with a lawyer (AT-032): offered, passed to a person, booked, another time asked, or called off; each act
  -- checked again here, and one that no longer holds sends nothing and calls a person.
  if v_meet is not null and c.person_id is not null then
    begin
      v_mid := nullif(v_meet ->> 'meeting_id', '')::uuid;
    exception when others then
      v_mid := null;
    end;
    if v_mid is not null then
      select * into m from work.client_meetings x where x.id = v_mid and x.conversation_id = c.id for update;
    end if;
    case v_meet ->> 'act'
      when 'offer', 'to_person' then
        if v_meet ->> 'act' = 'offer' and not exists (
             select 1 from core.memberships x where x.org_id = c.org_id
             and x.user_id = nullif(v_meet ->> 'lawyer_id', '')::uuid and x.firm_function in ('socio', 'advogado')) then
          v_reply := null;
          v_team := coalesce(v_team, nullif(left(btrim(coalesce(v_meet ->> 'fallback', '')), 300), ''));
        else
          update work.client_meetings set status = 'cancelled', cancelled_at = now(), cancel_reason = 'rescheduled',
                 updated_at = now()
          where conversation_id = c.id and status in ('offered', 'to_person');
          insert into work.client_meetings (org_id, conversation_id, case_id, lawyer_id, status, blocks, subject, offered,
                                            offered_at, replaces_id)
          values (c.org_id, c.id,
                  (select k.id from cases.cases k where k.id = nullif(v_meet ->> 'case_id', '')::uuid and k.org_id = c.org_id),
                  case when v_meet ->> 'act' = 'offer' then nullif(v_meet ->> 'lawyer_id', '')::uuid end,
                  case when v_meet ->> 'act' = 'offer' then 'offered' else 'to_person' end,
                  coalesce((v_meet ->> 'blocks')::boolean, false),
                  nullif(left(btrim(coalesce(v_meet ->> 'subject', '')), 200), ''),
                  case when v_meet ->> 'act' = 'offer' then coalesce(v_meet -> 'times', '[]'::jsonb) else '[]'::jsonb end,
                  now(),
                  (select x.id from work.client_meetings x where x.id = nullif(v_meet ->> 'replaces_id', '')::uuid
                   and x.conversation_id = c.id and x.status = 'scheduled'))
          returning * into m;
          if m.blocks and m.case_id is not null then
            insert into cases.case_pauses (org_id, case_id, meeting_id) values (c.org_id, m.case_id, m.id)
            on conflict (case_id) where ended_at is null do nothing;
            perform private.record_event('case', m.case_id::text, c.org_id, 'case.paused', jsonb_build_object('meeting', m.id));
          end if;
          if m.status = 'to_person' then
            v_team := coalesce(v_team, nullif(left(btrim(coalesce(v_meet ->> 'call_team', '')), 300), ''));
          end if;
        end if;
      when 'book' then
        select x into v_slot from jsonb_array_elements(m.offered) x where x ->> 'inicio' = v_meet ->> 'starts_at'
          and (x ->> 'inicio')::timestamptz > now();
        select * into v_set from work.meeting_settings x where x.org_id = c.org_id and x.user_id = m.lawyer_id;
        if m.id is null or m.status <> 'offered' or v_slot is null or v_set.user_id is null
           or exists (select 1 from unnest(private.meeting_busy(c.org_id, m.lawyer_id)) b
                      where b && tstzrange((v_slot ->> 'inicio')::timestamptz, (v_slot ->> 'fim')::timestamptz)) then
          v_reply := null;
          v_team := coalesce(v_team, nullif(left(btrim(coalesce(v_meet ->> 'fallback', '')), 300), ''));
        else
          update work.client_meetings
          set status = 'scheduled', starts_at = (v_slot ->> 'inicio')::timestamptz, ends_at = (v_slot ->> 'fim')::timestamptz,
              mode = v_set.mode, video_link = v_set.video_link, booked_at = now(), updated_at = now()
          where id = m.id;
          update work.client_meetings set status = 'cancelled', cancelled_at = now(), cancel_reason = 'rescheduled',
                 updated_at = now()
          where id = m.replaces_id and status = 'scheduled';
          -- A reminder a day before, only when the meeting is more than a day away: a nearer one was just confirmed.
          if (v_slot ->> 'inicio')::timestamptz > now() + interval '24 hours' then
            perform private.enqueue('msg.meeting_reminder', m.id::text, c.org_id, '{}'::jsonb,
              (v_slot ->> 'inicio')::timestamptz - interval '24 hours');
          end if;
          if m.case_id is not null then
            perform private.record_event('case', m.case_id::text, c.org_id, 'case.meeting_booked',
              jsonb_build_object('meeting', m.id));
          end if;
        end if;
      when 'other' then
        if m.id is not null and m.status = 'offered' then
          update work.client_meetings set status = 'to_person', updated_at = now() where id = m.id;
          v_team := coalesce(v_team, nullif(left(btrim(coalesce(v_meet ->> 'call_team', '')), 300), ''));
        end if;
      when 'cancel' then
        if m.id is not null and m.status in ('offered', 'to_person', 'scheduled') then
          update work.client_meetings set status = 'cancelled', cancelled_at = now(), cancel_reason = 'client',
                 updated_at = now()
          where id = m.id;
          -- A case stopped for the meeting stays stopped: a lawyer says how it goes on.
          if exists (select 1 from cases.case_pauses x where x.meeting_id = m.id and x.ended_at is null) then
            v_team := coalesce(v_team, nullif(left(btrim(coalesce(v_meet ->> 'call_team', '')), 300), ''));
          end if;
        end if;
      else
        null;
    end case;
  end if;

  -- The answer: to the outbox, or waiting for "Enviar".
  if v_reply is not null then
    if p_result ->> 'reply_mode' = 'send' or v_opened then
      insert into msg.messages (org_id, conversation_id, number_id, direction, kind, body, state, author)
      values (c.org_id, c.id, c.number_id, 'out', 'text', left(v_reply, 4096), 'queued', 'onejur')
      returning id into v_message;
      update msg.conversations
      set last_message_at = now(), last_preview = left(v_reply, 200), last_direction = 'out', updated_at = now()
      where id = c.id;
      perform private.enqueue('msg.send', v_message::text, c.org_id, '{}'::jsonb, now());
    else
      update msg.conversation_flow
      set draft = left(v_reply, 4096), draft_at = now(),
          draft_why = case when p_result ->> 'draft_why' = 'publicity' then 'publicity' else 'approval' end
      where conversation_id = c.id;
      perform private.attention_open('msg.draft_waits', c.org_id, 'conversation', c.id::text);
    end if;
  end if;

  -- Waiting for the team.
  if v_team is not null then
    perform private.record_event('conversation', c.id::text, c.org_id, 'conversation.called',
      jsonb_build_object('reason', v_team));
    update msg.conversation_flow
    set waits_team_since = coalesce(waits_team_since, now()), waits_reason = v_team
    where conversation_id = c.id;
    -- The lawyer of each open case of the client is told on their bell, once per wait (AT-031): what OneJur may not
    -- answer of a case goes to its lawyer.
    perform private.notify(r.responsible_id, c.org_id, 'conversas', 'atendimento.bell_client_waits',
      'waits:' || c.id::text || ':' || floor(extract(epoch from w.waits_team_since))::bigint || ':' || r.responsible_id::text,
      jsonb_build_object('name', coalesce(split_part(btrim(p.full_name), ' ', 1), c.profile_name, ''), 'number', r.number),
      '/atendimento?c=' || c.id::text)
    from (select distinct on (k.responsible_id) k.responsible_id, k.number
          from cases.parties x join cases.cases k on k.id = x.case_id
          join core.memberships mb on mb.org_id = k.org_id and mb.user_id = k.responsible_id
          where x.person_id = c.person_id and k.org_id = c.org_id and k.stage not in ('closed', 'refused')
          order by k.responsible_id, k.opened_at desc) r
    join msg.conversation_flow w on w.conversation_id = c.id
    left join core.people p on p.id = c.person_id
    where c.person_id is not null;
  end if;
  -- OneJur read the client and chose not to answer, nor call anyone: the wait is dropped, never counted (AT-052).
  if v_reply is null and v_team is null and jsonb_typeof(v_meet) is distinct from 'object'
     and jsonb_typeof(p_result -> 'open_case') is distinct from 'object'
     and jsonb_typeof(p_result -> 'refer') is distinct from 'object'
     and jsonb_typeof(p_result -> 'candidate') is distinct from 'object' then
    perform private.wait_drop(c.id, 'not_answered', 'onejur');
  end if;
  -- The Funil follows what the turn did (F12, mkt.funnel_follow).
  perform private.funnel_due(c.id);
  return jsonb_build_object('done', 'applied', 'case', v_case, 'message', v_message);
end
$$;
