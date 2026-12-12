-- msg.turn is due for every conversation OneJur holds with a message newer than its last turn and no job for it (E:
-- the hourly net), its number on and the person not stopped.
create or replace function worker.reconcile_turn() returns int
language sql volatile security definer set search_path = ''
as $$
  select count(private.enqueue('msg.turn', c.id::text, c.org_id, '{}'::jsonb, now()))::int
  from msg.conversations c
  join msg.numbers n on n.id = c.number_id and n.state = 'active'
  left join msg.conversation_flow w on w.conversation_id = c.id
  where c.holder = 'onejur'
    and not exists (select 1 from msg.stops s where s.org_id = c.org_id and s.wa_id = c.wa_id)
    and c.last_inbound_at > coalesce(w.seen_until, '-infinity'::timestamptz)
    and not exists (select 1 from ops.jobs j where j.kind = 'msg.turn' and j.key = c.id::text)
$$;
