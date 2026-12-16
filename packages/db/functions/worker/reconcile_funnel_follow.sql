-- The net of mkt.funnel_follow (rule 6): a conversation due for more than a minute whose job was lost is followed
-- again. Returns how many it enqueued.
create or replace function worker.reconcile_funnel_follow() returns int
language sql volatile security definer set search_path = ''
as $$
  with due as (
    select w.conversation_id, w.org_id from msg.conversation_flow w
    where w.funnel_due_at is not null and w.funnel_due_at < now() - interval '1 minute'
      and not exists (select 1 from ops.jobs j where j.kind = 'mkt.funnel_follow' and j.key = w.conversation_id::text)
    order by w.funnel_due_at
    limit 500
  )
  select count(private.enqueue('mkt.funnel_follow', d.conversation_id::text, d.org_id, '{}'::jsonb, now()))::int
  from due d
$$;
