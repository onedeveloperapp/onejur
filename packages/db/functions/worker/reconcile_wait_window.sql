-- The net of msg.wait_window: OneJur's waits open past the 24 hours, each woken once more.
create or replace function worker.reconcile_wait_window() returns int
language sql volatile security definer set search_path = ''
as $$
  select count(private.enqueue('msg.wait_window', w.id::text, w.org_id, '{}'::jsonb, now()))::int
  from msg.waits w
  where w.ended_at is null and w.dropped_at is null and w.owner = 'onejur'
    and w.started_at <= now() - interval '24 hours'
$$;
