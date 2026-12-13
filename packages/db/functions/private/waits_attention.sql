-- What waits for the team, in one rule (parity AT-052, AT-053): a client's wait open on the team's side is a line of
-- attention, for the person who holds the conversation or, while nobody does, for whoever answers clients; it closes
-- when the wait ends, is dropped, or goes back to OneJur. The bell, the Hoje and "Esperando você" read these lines.
create or replace function private.waits_attention() returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  if new.ended_at is null and new.dropped_at is null and new.owner = 'team' then
    perform private.attention_open('msg.waits_team', new.org_id, 'conversation', new.conversation_id::text, null,
      (select c.held_by from msg.conversations c where c.id = new.conversation_id));
  else
    perform private.attention_close('msg.waits_team', new.org_id, 'conversation', new.conversation_id::text);
  end if;
  return null;
end
$$;
