-- The process notices of a case written to the outbox (msg.client_notice; parity AT-058, D55), in one transaction: each
-- item is checked again against the case's record (still owed, nothing blocking it, inside the hours and the daily
-- ceiling, which a lock per firm keeps exact), reserved once per person, kind and occurrence, written as OneJur's
-- message in the person's conversation with the firm's number (opened when there is none, never counted as unread) and
-- sent through the outbox; then the case wakes again at p_later. Returns how many went to the outbox.
create or replace function worker.client_notice_write(p_case uuid, p_items jsonb, p_later timestamptz) returns int
language plpgsql volatile security definer set search_path = ''
as $$
declare
  c cases.cases;
  n msg.numbers;
  i jsonb;
  k record;
  v_body text;
  v_notice bigint;
  v_conversation uuid;
  v_message uuid;
  v_sent int := 0;
begin
  select * into c from cases.cases x where x.id = p_case;
  if not found then
    return 0;
  end if;
  perform pg_advisory_xact_lock(hashtext('notices:' || c.org_id::text));
  select * into n from msg.numbers x where x.org_id = c.org_id and x.state = 'active';
  for i in select * from jsonb_array_elements(coalesce(p_items, '[]'::jsonb)) loop
    v_body := btrim(coalesce(i ->> 'body', ''));
    if n.id is null or char_length(v_body) not between 1 and 4096 then
      continue;
    end if;
    select * into k from private.notice_candidates(p_case) x
    where x.kind = i ->> 'kind' and x.occurrence = i ->> 'occurrence' and x.person_id::text = i ->> 'person_id';
    if not found or k.due_at > now() or private.notice_blocker(c.org_id, k.wa_id) is not null then
      continue;
    end if;
    if not c.is_test and (private.notice_slot(k.uf) > now() or private.notice_quota_at(c.org_id) > now()) then
      continue;
    end if;
    insert into ops.outbound_notices (org_id, kind, channel, subject_type, subject_id, recipient, occurrence, state,
                                      sending_at)
    values (c.org_id, k.kind, 'whatsapp', 'case', p_case::text, k.person_id::text, k.occurrence, 'sending', now())
    on conflict (kind, subject_type, subject_id, recipient, occurrence) do nothing
    returning id into v_notice;
    if v_notice is null then
      continue;
    end if;
    -- The platform's usage (AT-017): a conversation OneJur opens with a notice is a new one too.
    if n.provider <> 'simulator'
       and not exists (select 1 from msg.conversations x where x.number_id = n.id and x.wa_id = k.wa_id) then
      perform private.usage_event('conversa.nova', c.org_id, null, n.provider);
    end if;
    insert into msg.conversations (org_id, number_id, wa_id, person_id)
    values (c.org_id, n.id, k.wa_id, k.person_id)
    on conflict (number_id, wa_id) do update
      set person_id = coalesce(msg.conversations.person_id, excluded.person_id), updated_at = now()
    returning id into v_conversation;
    insert into msg.messages (org_id, conversation_id, number_id, direction, kind, body, state, author, notice_id)
    values (c.org_id, v_conversation, n.id, 'out', 'text', v_body, 'queued', 'onejur', v_notice)
    returning id into v_message;
    update msg.conversations
    set last_message_at = now(), last_preview = left(v_body, 200), last_direction = 'out', updated_at = now()
    where id = v_conversation;
    perform private.enqueue('msg.send', v_message::text, c.org_id, '{}'::jsonb, now());
    v_sent := v_sent + 1;
  end loop;
  if p_later is not null then
    perform private.enqueue('msg.client_notice', p_case::text, c.org_id, '{}'::jsonb, greatest(p_later, now()));
  end if;
  return v_sent;
end
$$;
