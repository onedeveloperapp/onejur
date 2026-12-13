-- The client asked to stop (parity AT-052): their open waits with the firm are dropped.
create or replace function private.waits_stopped() returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  update msg.waits w set dropped_at = now(), dropped_why = 'stopped'
  from msg.conversations c
  where c.org_id = new.org_id and c.wa_id = new.wa_id and w.conversation_id = c.id
    and w.ended_at is null and w.dropped_at is null;
  return null;
end
$$;
