-- A person wrote in a conversation OneJur holds (parity AT-019): OneJur's turn comes a few seconds later, so the
-- messages a person sends one after the other are read together. Not when the conversation is with a person of the
-- firm or the firm's phone, its number is off, or the person asked it to stop.
create or replace function private.turn_due(p_conversation uuid) returns void
language plpgsql volatile security definer set search_path = ''
as $$
declare
  c msg.conversations;
begin
  select * into c from msg.conversations x where x.id = p_conversation;
  if not found or c.holder <> 'onejur' then
    return;
  end if;
  if not exists (select 1 from msg.numbers n where n.id = c.number_id and n.state = 'active') then
    return;
  end if;
  if exists (select 1 from msg.stops s where s.org_id = c.org_id and s.wa_id = c.wa_id) then
    return;
  end if;
  perform private.enqueue('msg.turn', c.id::text, c.org_id, '{}'::jsonb, now() + interval '5500 milliseconds');
end
$$;
