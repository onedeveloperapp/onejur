-- The notices of OneJur the person has not set aside (parity OP-027), the critical ones first, at most three: read
-- with the frame (api.my_frame), so a page asks nothing more. A person in no firm reads none.
create or replace function private.my_announcements() returns jsonb
language sql stable security definer set search_path = ''
as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', a.id, 'title', a.title, 'body', a.body, 'level', a.level,
    'link', a.link) order by a.rank, a.starts_at desc), '[]'::jsonb)
  from (
    select n.id, n.title, n.body, n.level, n.link, n.starts_at,
      case n.level when 'critical' then 0 when 'warning' then 1 else 2 end as rank
    from msg.announcements n
    where (select private.firm()) is not null
      and n.withdrawn_at is null and n.starts_at <= now() and (n.ends_at is null or n.ends_at > now())
      and not exists (select 1 from msg.announcement_dismissals d
                      where d.announcement_id = n.id and d.user_id = (select auth.uid()))
    order by rank, n.starts_at desc
    limit 3
  ) a
$$;
