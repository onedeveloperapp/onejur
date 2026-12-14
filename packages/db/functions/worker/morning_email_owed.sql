-- Who is owed the e-mail of the morning of a day (parity TR-044; docs/PLANO.md 4.5, work.morning_email): of a few
-- firms at a time, each person of the firm with an address who did not stop it and has no notice of that day yet,
-- whether they read the whole firm, and the firm's items of the day and the next two, from which the worker's rule
-- writes each one's lines. Each person's turn is reserved (worker.morning_email_reserve) before anything goes, so a
-- firm leaves this list as its people are served.
create or replace function worker.morning_email_owed(p_day date, p_firms int) returns jsonb
language sql stable security definer set search_path = ''
as $$
  with owed as (
    select m.org_id, m.user_id
    from core.memberships m
    join auth.users u on u.id = m.user_id
    where coalesce((select s.morning_email from core.person_settings s where s.user_id = m.user_id), true)
      and u.email is not null and u.deleted_at is null
      and not exists (
        select 1 from ops.outbound_notices n
        where n.kind = 'work.morning_email' and n.subject_type = 'person' and n.subject_id = m.user_id::text
          and n.recipient = m.user_id::text and n.occurrence = p_day::text)
  ),
  firms as (
    select distinct o.org_id from owed o order by o.org_id limit greatest(coalesce(p_firms, 5), 1)
  )
  select coalesce(jsonb_agg(jsonb_build_object(
    'org_id', f.org_id,
    'people', (select jsonb_agg(jsonb_build_object('user_id', o.user_id,
                                                   'whole_firm', private.agenda_whole_firm(f.org_id, o.user_id))
                                order by o.user_id)
               from owed o where o.org_id = f.org_id),
    'items', private.agenda_items(f.org_id, p_day, p_day + 2, false)) order by f.org_id), '[]'::jsonb)
  from firms f
$$;
