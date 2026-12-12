-- A lawyer's free times for a meeting (parity AT-032): from the system, never the AI. Their weekly hours in Brasília,
-- stepped by the meeting's length and gap, from p_from on and within the next 14 days, less what is already theirs
-- (busy, a list of [start, end) spans the caller gives: their meetings now, their hearings and the Agenda later); at
-- most p_count of them, in order.
create or replace function private.meeting_free_slots(p_org uuid, p_user uuid, p_from timestamptz, p_count int,
  p_busy tstzrange[] default '{}') returns table (starts timestamptz, ends timestamptz)
language sql stable security definer set search_path = ''
as $$
  with s as (
    select x.minutes, x.gap from work.meeting_settings x where x.org_id = p_org and x.user_id = p_user
  ),
  days as (
    select (date_trunc('day', p_from at time zone 'America/Sao_Paulo') + make_interval(days => d))::date as day
    from generate_series(0, 13) d
  ),
  spans as (
    select (days.day + h.starts) at time zone 'America/Sao_Paulo' as from_at,
           (days.day + h.ends) at time zone 'America/Sao_Paulo' as until_at
    from days
    join work.meeting_hours h on h.org_id = p_org and h.user_id = p_user and h.weekday = extract(dow from days.day)
  ),
  slots as (
    select g as starts, g + make_interval(mins => s.minutes) as ends
    from spans, s,
         generate_series(spans.from_at, spans.until_at - make_interval(mins => s.minutes),
                         make_interval(mins => s.minutes + s.gap)) g
  )
  select slots.starts, slots.ends
  from slots
  where slots.starts >= p_from
    and not exists (select 1 from unnest(coalesce(p_busy, '{}')) b where b && tstzrange(slots.starts, slots.ends))
  order by slots.starts
  limit greatest(coalesce(p_count, 3), 0)
$$;
