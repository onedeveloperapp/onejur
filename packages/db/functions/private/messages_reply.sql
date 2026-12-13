-- Whether a message of the firm answers the client or is a notice (parity AT-052): what the firm writes in the
-- conversation itself (OneJur's words in its turn and its steps, a person's message, the firm's phone) answers; what a
-- work sends on its own (a process notice, and whatever its writer marks as one) answers nobody. A reaction, WhatsApp's
-- own notes, the history brought in and what the client wrote carry no mark.
create or replace function private.messages_reply() returns trigger
language plpgsql set search_path = ''
as $$
begin
  if new.direction <> 'out' or new.origin = 'history' or new.kind in ('reaction', 'system') then
    new.reply := null;
  elsif new.reply is null then
    new.reply := new.notice_id is null;
  end if;
  return new;
end
$$;
