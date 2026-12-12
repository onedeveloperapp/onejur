-- A message of the outbox claimed for sending (msg.send; parity AT-013): from queued to sending, once, with what the
-- provider needs (the number, its connection whose token the vault opens, who it goes to and the text). Null when it is
-- no longer queued (sent by another try, or given up) or its number was disconnected, which fails it.
create or replace function worker.message_send_claim(p_message uuid) returns jsonb
language plpgsql volatile security definer set search_path = ''
as $$
declare
  m msg.messages;
  n msg.numbers;
  c msg.conversations;
begin
  select * into m from msg.messages x where x.id = p_message for update;
  if not found or m.state <> 'queued' then
    return null;
  end if;
  select * into n from msg.numbers x where x.id = m.number_id;
  if n.state <> 'active' then
    update msg.messages set state = 'failed', error_code = 'number_disconnected', updated_at = now() where id = m.id;
    update ops.outbound_notices set state = 'failed', reason = 'number_disconnected'
    where id = m.notice_id and state = 'sending';
    return null;
  end if;
  select * into c from msg.conversations x where x.id = m.conversation_id;
  update msg.messages set state = 'sending', updated_at = now() where id = m.id;
  return jsonb_build_object('org_id', m.org_id, 'provider', n.provider, 'connection_id', n.connection_id,
                            'phone_number_id', n.phone_number_id, 'to', c.wa_id, 'kind', m.kind, 'body', m.body);
end
$$;
