-- The morning's window closed (noon of Brasília) with people still owed that day's e-mail, the worker having been
-- stopped or late (parity TR-044; docs/PLANO.md 4.5): each is recorded as skipped, never sent out of its hour.
-- Answers how many.
create or replace function worker.morning_email_skip(p_day date) returns int
language sql volatile security definer set search_path = ''
as $$
  with gone as (
    insert into ops.outbound_notices (org_id, kind, channel, subject_type, subject_id, recipient, occurrence, state,
      reason, params)
    select m.org_id, 'work.morning_email', 'email', 'person', m.user_id::text, m.user_id::text, p_day::text, 'skipped',
           'past_window', jsonb_build_object('day', p_day)
    from core.memberships m
    join auth.users u on u.id = m.user_id
    where coalesce((select s.morning_email from core.person_settings s where s.user_id = m.user_id), true)
      and u.email is not null and u.deleted_at is null
    on conflict (kind, subject_type, subject_id, recipient, occurrence) do nothing
    returning 1
  )
  select count(*)::int from gone
$$;
