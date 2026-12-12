-- msg.send_scheduled is due for every message for later still waiting that has no job, at its own instant (I: the
-- hourly net).
create or replace function worker.reconcile_send_scheduled() returns int
language sql volatile security definer set search_path = ''
as $$
  select count(private.enqueue('msg.send_scheduled', s.id::text, s.org_id, '{}'::jsonb, s.send_at))::int
  from msg.scheduled_messages s
  where s.status = 'waiting'
    and not exists (select 1 from ops.jobs j where j.kind = 'msg.send_scheduled' and j.key = s.id::text)
$$;
