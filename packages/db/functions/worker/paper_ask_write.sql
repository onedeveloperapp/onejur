-- OneJur's word about documents written in the conversation (msg.paper_ask; parity AT-040): the message to the outbox,
-- and the document asked kept as the one the next file answers (or none, when nothing is asked). Written only where
-- the conversation still may be.
create or replace function worker.paper_ask_write(p_conversation uuid, p_body text, p_need uuid) returns boolean
language plpgsql volatile security definer set search_path = ''
as $$
declare
  c msg.conversations;
  v_body text := btrim(coalesce(p_body, ''));
  v_message uuid;
begin
  select * into c from msg.conversations x where x.id = p_conversation for update;
  if not found or c.holder = 'person' or c.last_inbound_at <= now() - interval '24 hours'
     or exists (select 1 from msg.stops s where s.org_id = c.org_id and s.wa_id = c.wa_id)
     or char_length(v_body) not between 1 and 4096 then
    return false;
  end if;
  if p_need is not null and not exists (select 1 from private.papers_owed(c.id) o where o.need_id = p_need) then
    return false;
  end if;
  insert into msg.messages (org_id, conversation_id, number_id, direction, kind, body, state, author)
  values (c.org_id, c.id, c.number_id, 'out', 'text', v_body, 'queued', 'onejur')
  returning id into v_message;
  update msg.conversations
  set last_message_at = now(), last_preview = left(v_body, 200), last_direction = 'out', updated_at = now()
  where id = c.id;
  insert into msg.conversation_flow (conversation_id, org_id, paper_asked, paper_asked_at)
  values (c.id, c.org_id, p_need, case when p_need is not null then now() end)
  on conflict (conversation_id) do update
  set paper_asked = excluded.paper_asked, paper_asked_at = excluded.paper_asked_at, updated_at = now();
  perform private.enqueue('msg.send', v_message::text, c.org_id, '{}'::jsonb, now());
  -- Nothing more asked: the check of the client's data may begin (AT-042).
  if p_need is null then
    perform private.enqueue('msg.data_check', c.id::text, c.org_id, '{}'::jsonb, now() + interval '30 seconds');
    -- And the questions about the account, once the check does not hold the conversation (AT-043).
    perform private.enqueue('msg.question', c.id::text, c.org_id, '{}'::jsonb, now() + interval '45 seconds');
  end if;
  return true;
end
$$;
