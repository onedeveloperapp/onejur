-- The net of msg.meeting_reminder: a meeting set and not yet reminded, with no work waiting for it, gets its reminder a
-- day before it begins, when it was booked more than a day ahead (a nearer one was just confirmed).
create or replace function worker.reconcile_meeting_reminder() returns int
language sql volatile security definer set search_path = ''
as $$
  select count(private.enqueue('msg.meeting_reminder', m.id::text, m.org_id, '{}'::jsonb,
                               greatest(now(), m.starts_at - interval '24 hours')))::int
  from work.client_meetings m
  where m.status = 'scheduled' and m.reminded_at is null and m.starts_at > now()
    and m.starts_at - interval '24 hours' > m.booked_at
    and not exists (select 1 from ops.jobs j where j.kind = 'msg.meeting_reminder' and j.key = m.id::text
                    and j.state in ('queued', 'running'))
$$;
