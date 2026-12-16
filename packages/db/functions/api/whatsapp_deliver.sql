-- What a vendor's delivery says, after the app checked its signature over the raw body and read it
-- (@onejur/whatsapp parseWebhook), applied in one transaction (parity AT-001, AT-004, AT-006, AT-013, AT-015): a
-- person's message opens or follows their conversation (the same message twice is one), SAIR stops what OneJur writes
-- on its own and VOLTAR takes it back; a status moves a message the firm sent and never back; an echo of the firm's
-- phone is kept as the phone's and the conversation is the phone's. Each event touches only a number of the provider the
-- delivery was signed for: a delivery signed by the simulator can only touch simulated numbers, of a firm whose
-- simulators the operator keeps on (the user, 2026-12-16). What it does not know is left. Called by the app's server
-- role. Returns how many events it applied.
create or replace function api.whatsapp_deliver(p_provider text, p_events jsonb) returns int
language plpgsql volatile security definer set search_path = ''
as $$
declare
  v_message uuid;
  e jsonb;
  n msg.numbers;
  c msg.conversations;
  v_wa text;
  v_at timestamptz;
  v_applied int := 0;
  v_rank jsonb := '{"sending": 0, "unconfirmed": 1, "sent": 2, "delivered": 3, "read": 4, "failed": 5}'::jsonb;
  v_word text;
  v_new boolean;
  v_own uuid;
  v_own_id text;
begin
  if p_provider is null or p_provider not in ('meta', 'openwa', 'simulator') or jsonb_typeof(p_events) <> 'array' then
    raise exception 'delivery_invalid' using errcode = '22023';
  end if;
  for e in select x from jsonb_array_elements(p_events) x loop
    select * into n from msg.numbers x
    where x.provider = p_provider and x.phone_number_id = e ->> 'phoneNumberId' and x.state = 'active'
      and (p_provider <> 'simulator' or private.firm_stand_ins(x.org_id));
    if not found then
      continue;
    end if;
    v_at := coalesce((e ->> 'timestamp')::timestamptz, now());
    if e ->> 'type' = 'message' then
      v_wa := regexp_replace(coalesce(e ->> 'from', ''), '[^0-9]', '', 'g');
      continue when v_wa !~ '^[0-9]{8,15}$';
      v_new := not exists (select 1 from msg.conversations x where x.number_id = n.id and x.wa_id = v_wa);
      insert into msg.conversations (org_id, number_id, wa_id, profile_name)
      values (n.org_id, n.id, v_wa, nullif(left(btrim(coalesce(e ->> 'contactName', '')), 200), ''))
      on conflict (number_id, wa_id) do update
      set profile_name = coalesce(excluded.profile_name, msg.conversations.profile_name)
      returning * into c;
      insert into msg.messages (org_id, conversation_id, number_id, direction, wa_message_id, kind, body, media, reply_to,
                                state, author, wa_at)
      values (n.org_id, c.id, n.id, 'in', e ->> 'providerMessageId',
              case when e ->> 'kind' in ('text', 'template', 'image', 'document', 'audio', 'video', 'sticker', 'location',
                                         'contacts', 'reaction', 'interactive', 'button', 'system')
                   then e ->> 'kind' else 'unsupported' end,
              left(e ->> 'body', 4096), case when jsonb_typeof(e -> 'media') = 'object' then e -> 'media' end,
              e ->> 'replyTo', 'received', 'client', v_at)
      on conflict (number_id, wa_message_id) do nothing
      returning id into v_message;
      continue when not found;
      -- The platform's usage (AT-017): a new conversation, and one that came from an ad, by the number's provider; the
      -- simulator's are tests and count nothing.
      if v_new and n.provider <> 'simulator' then
        perform private.usage_event('conversa.nova', n.org_id, null, n.provider);
      end if;
      if jsonb_typeof(e -> 'adReferral') = 'object' and n.provider <> 'simulator' then
        perform private.usage_event('conversa.anuncio', n.org_id, null, n.provider);
      end if;
      -- The ad the conversation came from (AT-016): what the referral says of the ad, nothing of the person.
      if jsonb_typeof(e -> 'adReferral') = 'object' then
        update msg.conversations
        set ad_referral = jsonb_strip_nulls(jsonb_build_object(
              'source_type', left(e #>> '{adReferral,sourceType}', 40), 'source_id', left(e #>> '{adReferral,sourceId}', 100),
              'source_url', left(e #>> '{adReferral,sourceUrl}', 500), 'headline', left(e #>> '{adReferral,headline}', 200),
              'ctwa_clid', left(e #>> '{adReferral,ctwaClid}', 200))),
            ad_at = v_at
        where id = c.id;
      end if;
      -- A media is fetched from the vendor and kept among the firm's files (AT-012).
      if jsonb_typeof(e -> 'media') = 'object' then
        update msg.messages set media_state = 'fetching' where id = v_message;
        perform private.enqueue('msg.fetch_media', v_message::text, n.org_id, '{}'::jsonb, now());
      end if;
      -- The browser's notice to who holds the conversation (parity AT-054).
      if c.holder = 'person' then
        perform private.push_due(c.held_by, n.org_id, 'm:' || v_message);
      end if;
      update msg.conversations
      set last_inbound_at = greatest(coalesce(last_inbound_at, v_at), v_at),
          last_message_at = greatest(coalesce(last_message_at, v_at), v_at),
          last_preview = left(coalesce(e ->> 'body', '[' || coalesce(e ->> 'kind', 'mensagem') || ']'), 200),
          last_direction = 'in', unread = unread + 1, state = 'open', updated_at = now()
      where id = c.id;
      -- The Funil follows the person's message (F12): their card, and the firm's own stages OneJur reads.
      perform private.funnel_due(c.id);
      v_word := private.stop_word(e ->> 'body');
      if v_word = 'stop' then
        insert into msg.stops (org_id, wa_id, source) values (n.org_id, v_wa, 'keyword')
        on conflict (org_id, wa_id) do nothing;
        -- SAIR revokes the authorization of the firm's broadcasts too (D35; AT-067).
        update msg.authorizations set revoked_at = now(), revoked_how = 'sair'
        where org_id = n.org_id and wa_id = v_wa and revoked_at is null;
      elsif v_word = 'back' then
        delete from msg.stops s where s.org_id = n.org_id and s.wa_id = v_wa and s.source = 'keyword';
      elsif exists (select 1 from msg.conversation_flow w where w.conversation_id = c.id and w.chat_step is not null) then
        -- An answer to the check of the client's data: its own step reads it, not the turn (AT-042).
        perform private.enqueue('msg.data_check', c.id::text, n.org_id, '{}'::jsonb, now() + interval '3 seconds');
      elsif e ->> 'kind' in ('image', 'document') and jsonb_typeof(e -> 'media') = 'object'
            and exists (select 1 from msg.conversation_flow w where w.conversation_id = c.id and w.paper_asked is not null) then
        -- A file that answers the document OneJur asked: the documents' own word answers it, not the turn (AT-040).
        null;
      elsif e ->> 'kind' = 'text' and private.paper_not_have(c.id, e ->> 'body') then
        -- "Não tenho" to a document the client may not have: the case goes on without it, and the next is asked.
        null;
      elsif e ->> 'kind' = 'text' and private.question_said(c.id, v_message, e ->> 'body') then
        -- An answer to the question OneJur asked about the client's account: kept, and the next asked (AT-043).
        null;
      elsif e ->> 'kind' = 'audio' and jsonb_typeof(e -> 'media') = 'object' and c.holder <> 'person'
            and exists (select 1 from msg.conversation_flow w
                        join private.questions_owed(c.id) o on o.answer_id = w.question_asked
                        where w.conversation_id = c.id) then
        -- An audio while a question waits: heard first, and its transcript is the answer (worker.audio_transcribed).
        null;
      elsif c.holder <> 'person' and exists (select 1 from msg.conversation_flow w
                                             join private.questions_owed(c.id) o on o.answer_id = w.question_asked
                                             where w.conversation_id = c.id) then
        -- Something other than a text while a question waits: the question asked again, to be answered in words.
        perform private.enqueue('msg.question', c.id::text, n.org_id, jsonb_build_object('again', true),
                                now() + interval '3 seconds');
      elsif e ->> 'kind' = 'text' and c.holder <> 'person' and c.person_id is not null
            and not exists (select 1 from msg.conversation_flow w where w.conversation_id = c.id
                            and (w.paper_asked is not null or w.chat_step is not null))
            and exists (select 1 from private.questions_owed(c.id)) then
        -- A client who owes answers about their account and writes: one thing at a time, the question first (AT-045).
        perform private.enqueue('msg.question', c.id::text, n.org_id, '{}'::jsonb, now() + interval '3 seconds');
      else
        perform private.turn_due(c.id);
        -- A client who writes wakes the links of their cases still owed (AT-047), a moment after the turn's answer.
        perform private.enqueue('msg.client_link', k.case_id::text, n.org_id, '{}'::jsonb, now() + interval '10 seconds')
        from (select distinct x.case_id from cases.parties x join cases.cases cc on cc.id = x.case_id
              where x.person_id = c.person_id and cc.stage in ('intake', 'documents', 'signature')) k
        where c.person_id is not null and exists (select 1 from private.links_owed(k.case_id));
        -- And the signing links still owed (AT-041).
        perform private.enqueue('msg.signature_link', k.case_id::text, n.org_id, '{}'::jsonb, now() + interval '15 seconds')
        from (select distinct x.case_id from cases.parties x where x.person_id = c.person_id) k
        where c.person_id is not null and exists (select 1 from private.signature_links_owed(k.case_id));
      end if;
      v_applied := v_applied + 1;
    elsif e ->> 'type' = 'status' then
      update msg.messages m
      set state = e ->> 'status', error_code = case when e ->> 'status' = 'failed'
                                                    then left(lower(regexp_replace(coalesce(e ->> 'errorCode', 'failed'),
                                                                                   '[^a-zA-Z0-9_]', '_', 'g')), 63) end,
          updated_at = now()
      where m.number_id = n.id and m.wa_message_id = e ->> 'providerMessageId' and m.direction = 'out'
        and e ->> 'status' in ('sent', 'delivered', 'read', 'failed')
        and coalesce((v_rank ->> m.state)::int, 0) < (v_rank ->> (e ->> 'status'))::int;
      if found then
        v_applied := v_applied + 1;
      end if;
    elsif e ->> 'type' = 'echo' then
      v_wa := regexp_replace(coalesce(e ->> 'to', ''), '[^0-9]', '', 'g');
      continue when v_wa !~ '^[0-9]{8,15}$';
      -- WhatsApp Web tells of every message its session sends, OneJur's own included, before or after the worker kept
      -- the id the gateway answered: such an echo is OneJur's message (the same text to the same person, sent in the last
      -- ten minutes), never the phone's, and gives its id to the message that has none yet (the user, 2026-12-15).
      if n.provider = 'openwa' and e ->> 'kind' = 'text'
         and not exists (select 1 from msg.messages y where y.number_id = n.id
                         and y.wa_message_id = e ->> 'providerMessageId') then
        select x.id, x.wa_message_id into v_own, v_own_id
        from msg.messages x
        join msg.conversations cv on cv.id = x.conversation_id
        where x.number_id = n.id and cv.wa_id = v_wa and x.direction = 'out' and x.author <> 'phone'
          and x.state <> 'failed' and x.created_at > now() - interval '10 minutes'
          and x.body is not distinct from left(e ->> 'body', 4096)
        order by (x.wa_message_id is null) desc, x.created_at
        limit 1;
        if v_own is not null then
          if v_own_id is null then
            update msg.messages
            set wa_message_id = e ->> 'providerMessageId',
                state = case when state = 'unconfirmed' then 'sent' else state end, updated_at = now()
            where id = v_own;
          end if;
          v_applied := v_applied + 1;
          continue;
        end if;
      end if;
      if n.provider <> 'simulator'
         and not exists (select 1 from msg.conversations x where x.number_id = n.id and x.wa_id = v_wa) then
        perform private.usage_event('conversa.nova', n.org_id, null, n.provider);
      end if;
      insert into msg.conversations (org_id, number_id, wa_id) values (n.org_id, n.id, v_wa)
      on conflict (number_id, wa_id) do update set updated_at = now()
      returning * into c;
      insert into msg.messages (org_id, conversation_id, number_id, direction, origin, wa_message_id, kind, body, state,
                                author, wa_at)
      values (n.org_id, c.id, n.id, 'out', 'app', e ->> 'providerMessageId',
              case when e ->> 'kind' in ('text', 'image', 'document', 'audio', 'video', 'sticker') then e ->> 'kind'
                   else 'unsupported' end,
              left(e ->> 'body', 4096), 'sent', 'phone', v_at)
      on conflict (number_id, wa_message_id) do nothing;
      continue when not found;
      update msg.conversations
      set last_message_at = greatest(coalesce(last_message_at, v_at), v_at),
          last_preview = left(coalesce(e ->> 'body', '[mensagem]'), 200), last_direction = 'out',
          holder = 'phone', held_by = null, updated_at = now()
      where id = c.id;
      -- The firm's phone wrote: the Funil sees a person of the team in the conversation (F12).
      perform private.funnel_due(c.id);
      v_applied := v_applied + 1;
    end if;
  end loop;
  return v_applied;
end
$$;
