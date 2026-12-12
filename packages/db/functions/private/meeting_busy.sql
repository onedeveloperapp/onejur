-- What already fills a lawyer's time (parity AT-032): their meetings set with clients. Their hearings and the Agenda
-- join with F6 and F7.
create or replace function private.meeting_busy(p_org uuid, p_user uuid) returns tstzrange[]
language sql stable security definer set search_path = ''
as $$
  select coalesce(array_agg(tstzrange(m.starts_at, m.ends_at)), '{}')
  from work.client_meetings m
  where m.org_id = p_org and m.lawyer_id = p_user and m.status = 'scheduled' and m.ends_at > now()
$$;
