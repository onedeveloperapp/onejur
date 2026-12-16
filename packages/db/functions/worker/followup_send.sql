-- A message of remarketing goes (mkt.followup_send; parity MK-015), as the rule remarketing-v1 said it is owed, with the
-- card locked by the caller, checked here against what only the database knows: the card still open; the conversation
-- with OneJur, its number active, no SAIR, and within the 24 hours of WhatsApp (past them nothing goes, D55). Each step
-- of each silence once (ops.outbound_notices, the occurrence the silence and the step, the recipient the person's
-- WhatsApp); the message is OneJur's in the conversation, through the outbox (msg.send), and what OneJur did counts it
-- when it went (worker.message_sent). The card's timeline says it. Returns what came of it.
create or replace function worker.followup_send(p_card uuid, p_step int, p_total int, p_silence timestamptz,
  p_body text, p_by text, p_version text) returns text
language plpgsql volatile security definer set search_path = ''
as $$
declare
  card mkt.funnel_cards;
  c msg.conversations;
  v_body text := btrim(coalesce(p_body, ''));
  v_notice bigint;
  v_message uuid;
begin
  if p_step not between 1 and 3 or p_total not between p_step and 3 or p_silence is null
     or p_by not in ('ai', 'onejur') or coalesce(p_version, '') !~ '^remarketing-v[0-9]+$'
     or char_length(v_body) not between 2 and 700 then
    raise exception 'followup_send_invalid' using errcode = '22023';
  end if;
  select * into card from mkt.funnel_cards f where f.id = p_card for update;
  if not found or card.outcome is not null or card.conversation_id is null then
    return 'gone';
  end if;
  select * into c from msg.conversations x where x.id = card.conversation_id for update;
  if c.state <> 'open' or c.holder <> 'onejur' then
    return 'team';
  end if;
  if not exists (select 1 from msg.numbers n where n.id = c.number_id and n.state = 'active') then
    return 'number';
  end if;
  if exists (select 1 from msg.stops t where t.org_id = c.org_id and t.wa_id = c.wa_id) then
    return 'opted_out';
  end if;
  -- The silence is the one the rule counted (its instant read in milliseconds): a message of the person since ends it.
  if c.last_inbound_at is null or c.last_inbound_at <= now() - interval '24 hours'
     or c.last_inbound_at >= p_silence + interval '1 millisecond' then
    return 'window';
  end if;
  insert into ops.outbound_notices (org_id, kind, channel, subject_type, subject_id, recipient, occurrence, state,
                                    sending_at, params)
  values (card.org_id, 'mkt.remarketing', 'whatsapp', 'funnel_card', card.id::text, c.wa_id,
          to_char(p_silence at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"') || ':' || p_step, 'sending', now(),
          jsonb_build_object('step', p_step, 'total', p_total, 'by', p_by, 'rule', p_version))
  on conflict (kind, subject_type, subject_id, recipient, occurrence) do nothing
  returning id into v_notice;
  if v_notice is null then
    return 'kept';
  end if;
  insert into msg.messages (org_id, conversation_id, number_id, direction, kind, body, state, author, notice_id)
  values (c.org_id, c.id, c.number_id, 'out', 'text', v_body, 'queued', 'onejur', v_notice)
  returning id into v_message;
  update msg.conversations
  set last_message_at = now(), last_preview = left(v_body, 200), last_direction = 'out', updated_at = now()
  where id = c.id;
  perform private.enqueue('msg.send', v_message::text, c.org_id, '{}'::jsonb, now());
  perform private.record_event('funnel_card', card.id::text, card.org_id, 'remarketing.sent',
    jsonb_build_object('step', p_step, 'total', p_total));
  return 'sent';
end
$$;
