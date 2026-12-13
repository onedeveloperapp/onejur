-- Who holds a conversation moves its wait (parity AT-052): taken by a person or the firm's phone, the open wait is the
-- team's; given back to OneJur, a wait that began with OneJur calling a person is dropped (nobody answered it), and one
-- the client opened is OneJur's again.
create or replace function private.waits_holder() returns trigger
language plpgsql security definer set search_path = ''
as $$
declare
  w msg.waits;
begin
  if new.holder is not distinct from old.holder then
    return null;
  end if;
  if new.holder <> 'onejur' then
    update msg.waits set owner = 'team'
    where conversation_id = new.id and ended_at is null and dropped_at is null;
    return null;
  end if;
  select * into w from msg.waits x where x.conversation_id = new.id and x.ended_at is null and x.dropped_at is null;
  if not found then
    return null;
  end if;
  if w.cause = 'called' then
    perform private.wait_drop(new.id, 'given_back');
  else
    update msg.waits set owner = 'onejur' where id = w.id;
    perform private.enqueue('msg.wait_window', w.id::text, w.org_id, '{}'::jsonb, w.started_at + interval '24 hours');
  end if;
  return null;
end
$$;
