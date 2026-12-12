-- msg.send is due for every message queued with no job for it; one left sending for ten minutes by a worker that died is
-- unconfirmed, never sent again (E: the hourly net).
create or replace function worker.reconcile_message_send() returns int
language plpgsql volatile security definer set search_path = ''
as $$
declare
  v int;
begin
  update msg.messages set state = 'unconfirmed', updated_at = now()
  where state = 'sending' and updated_at < now() - interval '10 minutes';
  select count(private.enqueue('msg.send', m.id::text, m.org_id, '{}'::jsonb, now()))::int into v
  from msg.messages m
  where m.state = 'queued'
    and not exists (select 1 from ops.jobs j where j.kind = 'msg.send' and j.key = m.id::text);
  return v;
end
$$;
