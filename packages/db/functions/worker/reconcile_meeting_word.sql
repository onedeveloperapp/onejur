-- The net of msg.meeting_word: an ask a lawyer's outcome opened that OneJur has not yet written to the client (no
-- message after it in the conversation and no work waiting for it), in the last day.
create or replace function worker.reconcile_meeting_word() returns int
language sql volatile security definer set search_path = ''
as $$
  select count(private.enqueue('msg.meeting_word', m.id::text, m.org_id, '{}'::jsonb, now()))::int
  from work.client_meetings m
  where m.created_at > now() - interval '1 day'
    and m.status in ('offered', 'to_person')
    and exists (select 1 from work.client_meetings x where x.conversation_id = m.conversation_id and x.status = 'done'
                and x.decided_at between m.created_at - interval '1 minute' and m.created_at + interval '1 minute')
    and not exists (select 1 from msg.messages g where g.conversation_id = m.conversation_id and g.direction = 'out'
                    and g.created_at >= m.created_at)
    and not exists (select 1 from ops.jobs j where j.kind = 'msg.meeting_word' and j.key = m.id::text
                    and j.state in ('queued', 'running'))
$$;
