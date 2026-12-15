-- The net of msg.web_unlink (the user, 2026-12-15): every session of OpenWA no row uses any more and never ended there
-- (a number disconnected, a linking that ended without a number, OneJur's number replaced or cut), with no work waiting.
create or replace function worker.reconcile_web_unlink() returns int
language sql volatile security definer set search_path = ''
as $$
  select count(private.enqueue('msg.web_unlink', s.session_id, s.org_id, '{}'::jsonb, now()))::int
  from (
    select n.phone_number_id as session_id, n.org_id
    from msg.numbers n
    where n.provider = 'openwa' and n.state = 'disconnected' and n.session_ended_at is null
    union
    select l.session_id, l.org_id
    from msg.web_links l
    where l.session_id is not null and l.number_id is null and l.state <> 'linked' and l.ended_at is not null
      and l.session_ended_at is null
    union
    select p.session_id, null::uuid
    from msg.platform_numbers p
    where p.state = 'disconnected' and p.session_ended_at is null
  ) s
  where worker.web_unlink_due(s.session_id)
    and not exists (select 1 from ops.jobs j where j.kind = 'msg.web_unlink' and j.key = s.session_id
                    and j.state in ('queued', 'running'))
$$;
