-- The Monday's window closed (noon of Brasília) with people still owed that week's summary, the worker having been
-- stopped or late (parity TR-080; docs/PLANO.md 4.5): each is recorded as skipped, never sent out of its hour.
-- Answers how many.
create or replace function worker.weekly_digest_skip(p_week date) returns int
language sql volatile security definer set search_path = ''
as $$
  with gone as (
    insert into ops.outbound_notices (org_id, kind, channel, subject_type, subject_id, recipient, occurrence, state,
      reason, params)
    select m.org_id, 'work.weekly_digest', 'email', 'person', m.user_id::text, m.user_id::text, p_week::text, 'skipped',
           'past_window', jsonb_build_object('week', p_week)
    from core.memberships m
    join auth.users u on u.id = m.user_id
    where coalesce((select s.weekly_digest from core.person_settings s where s.user_id = m.user_id), true)
      and u.email is not null and u.deleted_at is null
      and private.gestao_decides_for(m.org_id, m.user_id)
    on conflict (kind, subject_type, subject_id, recipient, occurrence) do nothing
    returning 1
  )
  select count(*)::int from gone
$$;
