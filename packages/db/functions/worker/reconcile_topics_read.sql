-- The net of mkt.topics_read (E, hourly): a reading still due with no job, never asked of the AI or held a day ago,
-- gets one. Returns how many it enqueued.
create or replace function worker.reconcile_topics_read() returns int
language sql volatile security definer set search_path = ''
as $$
  select count(private.enqueue('mkt.topics_read', t.id::text, t.org_id))::int
  from mkt.asked_topics t
  where t.state = 'due' and (t.asked_at is null or t.asked_at < now() - interval '1 day')
    and not exists (select 1 from ops.jobs j where j.kind = 'mkt.topics_read' and j.key = t.id::text)
$$;
