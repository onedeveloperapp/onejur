-- The notices to the firms for the operator's console (parity OP-027), newest first: where each stands (waiting, live,
-- ended, withdrawn) and how many people set it aside.
create or replace function admin.announcements()
returns table (
  id uuid,
  title text,
  body text,
  level text,
  link text,
  starts_at timestamptz,
  ends_at timestamptz,
  state text,
  dismissed integer,
  created_at timestamptz
)
language plpgsql stable security definer set search_path = ''
as $$
begin
  if not private.operator_ok() then
    raise exception 'not_operator' using errcode = '42501';
  end if;
  return query
  select a.id, a.title, a.body, a.level, a.link, a.starts_at, a.ends_at,
    case
      when a.withdrawn_at is not null then 'withdrawn'
      when a.ends_at is not null and a.ends_at <= now() then 'ended'
      when a.starts_at > now() then 'waiting'
      else 'live'
    end,
    (select count(*)::int from msg.announcement_dismissals d where d.announcement_id = a.id),
    a.created_at
  from msg.announcements a
  order by a.created_at desc
  limit 100;
end
$$;
