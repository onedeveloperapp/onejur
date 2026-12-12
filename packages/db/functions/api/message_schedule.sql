-- A person of the firm keeps a message to go later in a conversation (parity AT-050), at aal2, never in a support
-- visit: from a minute ahead to thirty days ahead. It goes under the rules of a message sent by hand at that moment
-- (worker.scheduled_send). On the record without the text. Returns the message for later.
create or replace function api.message_schedule(p_conversation uuid, p_body text, p_at timestamptz) returns uuid
language plpgsql volatile security definer set search_path = ''
as $$
declare
  v_firm uuid := private.firm();
  v_body text := btrim(coalesce(p_body, ''));
  v_id uuid;
begin
  if auth.uid() is null or v_firm is null or not private.aal_ok() then
    raise exception 'no_firm' using errcode = '42501';
  end if;
  if current_setting('app.visit', true) = 'on' then
    raise exception 'not_in_visit' using errcode = '42501';
  end if;
  if char_length(v_body) not between 1 and 4096 then
    raise exception 'message_invalid' using errcode = '22023';
  end if;
  if p_at is null or p_at < now() + interval '1 minute' or p_at > now() + interval '30 days' then
    raise exception 'schedule_when' using errcode = '22023';
  end if;
  if not exists (select 1 from msg.conversations c where c.id = p_conversation and c.org_id = v_firm) then
    raise exception 'conversation_not_found' using errcode = 'P0002';
  end if;
  insert into msg.scheduled_messages (org_id, conversation_id, author, body, send_at)
  values (v_firm, p_conversation, auth.uid(), v_body, p_at)
  returning id into v_id;
  perform private.enqueue('msg.send_scheduled', v_id::text, v_firm, '{}'::jsonb, p_at);
  perform private.record_audit('msg.message_scheduled', v_firm, 'conversation', p_conversation::text,
    jsonb_build_object('at', p_at));
  return v_id;
end
$$;
