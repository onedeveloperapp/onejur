-- A message moves the client's wait (parity AT-052): the client's opens one when none is open (what they write
-- meanwhile opens no second), since they sent it (the vendor's time, never later than OneJur received it); an answer of
-- the firm ends it, a person's or the phone's always, OneJur's own only while the wait is OneJur's. OneJur's answer a
-- person approved before it went (approved_by) is that person's answer to the wait.
create or replace function private.waits_message() returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  if new.direction = 'in' then
    if new.kind not in ('reaction', 'system') then
      perform private.wait_open(new.conversation_id, least(coalesce(new.wa_at, new.created_at), new.created_at), new.id,
                                'message');
    end if;
  elsif new.reply then
    update msg.waits w
    set ended_at = least(coalesce(new.wa_at, new.created_at), new.created_at),
        ended_by = case when new.author = 'onejur' and new.approved_by is null then 'onejur' else 'person' end,
        end_message_id = new.id
    where w.conversation_id = new.conversation_id and w.ended_at is null and w.dropped_at is null
      and (new.author <> 'onejur' or new.approved_by is not null or w.owner = 'onejur');
  end if;
  return null;
end
$$;
