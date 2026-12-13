-- A person of the firm takes a conversation from OneJur, or gives it back (parity AT-020), at aal2: with a person,
-- OneJur does not answer in it; given back, OneJur answers again. Reading it clears what was not read. Returns who holds it.
create or replace function api.conversation_hold(p_conversation uuid, p_hold text) returns text
language plpgsql volatile security definer set search_path = ''
as $$
declare
  firm uuid := private.firm();
  c msg.conversations;
begin
  if auth.uid() is null or firm is null or not private.aal_ok() then
    raise exception 'no_firm' using errcode = '42501';
  end if;
  if current_setting('app.visit', true) = 'on' then
    raise exception 'not_in_visit' using errcode = '42501';
  end if;
  if p_hold is null or p_hold not in ('take', 'give_back', 'read') then
    raise exception 'hold_invalid' using errcode = '22023';
  end if;
  select * into c from msg.conversations x where x.id = p_conversation and x.org_id = firm for update;
  if not found then
    raise exception 'conversation_not_found' using errcode = 'P0002';
  end if;
  if p_hold = 'take' then
    update msg.conversations set holder = 'person', held_by = auth.uid(), unread = 0, updated_at = now() where id = c.id;
    perform private.flow_person(c.id);
    if c.holder is distinct from 'person' or c.held_by is distinct from auth.uid() then
      perform private.record_event('conversation', c.id::text, firm, 'conversation.taken');
    end if;
  elsif p_hold = 'give_back' then
    update msg.conversations set holder = 'onejur', held_by = null, updated_at = now() where id = c.id;
    if c.holder <> 'onejur' then
      perform private.record_event('conversation', c.id::text, firm, 'conversation.given_back');
    end if;
  elsif c.unread > 0 then
    update msg.conversations set unread = 0, updated_at = now() where id = c.id;
  end if;
  return (select x.holder from msg.conversations x where x.id = c.id);
end
$$;
