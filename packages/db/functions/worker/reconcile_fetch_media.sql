-- The net of msg.fetch_media: a media received in the last week, not yet kept, gone or refused, with no work waiting.
create or replace function worker.reconcile_fetch_media() returns int
language sql volatile security definer set search_path = ''
as $$
  select count(private.enqueue('msg.fetch_media', m.id::text, m.org_id, '{}'::jsonb, now()))::int
  from msg.messages m
  where m.direction = 'in' and m.media is not null and m.media_file_id is null
    and coalesce(m.media_state, 'fetching') = 'fetching' and m.created_at > now() - interval '7 days'
    and not exists (select 1 from ops.jobs j where j.kind = 'msg.fetch_media' and j.key = m.id::text
                    and j.state in ('queued', 'running'))
$$;
