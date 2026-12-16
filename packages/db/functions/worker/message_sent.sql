-- What the provider answered of a message claimed for sending (msg.send): sent with its id at the vendor, refused with
-- its code, or unconfirmed (no answer: it may have gone, so it is never sent again). Only a message being sent.
create or replace function worker.message_sent(p_message uuid, p_outcome text, p_wa_message_id text, p_code text)
returns text
language plpgsql volatile security definer set search_path = ''
as $$
declare
  m msg.messages;
begin
  select * into m from msg.messages x where x.id = p_message for update;
  if not found or m.state <> 'sending' then
    return 'nothing';
  end if;
  if p_outcome not in ('sent', 'failed', 'unconfirmed') then
    raise exception 'outcome_invalid' using errcode = '22023';
  end if;
  update msg.messages
  set state = p_outcome,
      wa_message_id = case when p_outcome = 'sent' then nullif(p_wa_message_id, '') end,
      error_code = case when p_outcome = 'failed'
                        then left(lower(regexp_replace(coalesce(p_code, 'failed'), '[^a-zA-Z0-9_]', '_', 'g')), 63) end,
      updated_at = now()
  where id = m.id;
  -- What OneJur wrote and went counts as its work (TR-049): a message of remarketing (MK-019), a notice to the client,
  -- or an answer in the conversation.
  if p_outcome = 'sent' and m.author = 'onejur' then
    if m.notice_id is not null and exists (select 1 from ops.outbound_notices n
                                           where n.id = m.notice_id and n.kind = 'mkt.remarketing') then
      perform private.record_work('mkt.remarketing_sent', m.org_id, null, 'conversation', m.conversation_id::text);
    elsif m.notice_id is not null then
      perform private.record_work('msg.client_notice', m.org_id, null, 'conversation', m.conversation_id::text);
    elsif coalesce(m.reply, true) then
      perform private.record_work('msg.replied', m.org_id, null, 'conversation', m.conversation_id::text);
    end if;
  end if;
  -- A process notice stands as its message does (parity AT-058).
  if m.notice_id is not null then
    update ops.outbound_notices
    set state = p_outcome, sent_at = case when p_outcome = 'sent' then now() end,
        reason = case when p_outcome = 'failed' then left(coalesce(p_code, 'failed'), 63) end
    where id = m.notice_id and state = 'sending';
  end if;
  return p_outcome;
end
$$;
