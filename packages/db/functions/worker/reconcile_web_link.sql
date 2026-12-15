-- The net of msg.web_link (the user, 2026-12-15): a linking by QR still open and younger than ten minutes whose work was
-- lost is read again; an older one is ended by the next one asked.
create or replace function worker.reconcile_web_link() returns int
language sql volatile security definer set search_path = ''
as $$
  select count(private.enqueue('msg.web_link', l.id::text, l.org_id, '{}'::jsonb, now()))::int
  from msg.web_links l
  where l.ended_at is null and l.created_at > now() - interval '10 minutes'
    and not exists (select 1 from ops.jobs j where j.kind = 'msg.web_link' and j.key = l.id::text
                    and j.state in ('queued', 'running'))
$$;
