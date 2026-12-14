-- Who answers for an item of the Agenda (parity TR-040; the old 0132 and 0219): the lawyers of its lawsuit, else who
-- is responsible for its case, and who goes to it when it is a hearing; only people still of the firm. Switching a
-- person off on the Agenda hides what is theirs; the morning's e-mail and the calendar link of a person who does not
-- read the whole firm carry only what is theirs.
create or replace function private.agenda_people(p_org uuid, p_lawsuit uuid, p_responsible uuid, p_attendee uuid)
returns uuid[]
language sql stable security definer set search_path = ''
as $$
  with lawyers as (
    select w.user_id from lawsuits.lawyers w
    where w.lawsuit_id = p_lawsuit
      and exists (select 1 from core.memberships m where m.org_id = p_org and m.user_id = w.user_id)
  ),
  base as (
    select user_id from lawyers
    union
    select p_responsible where not exists (select 1 from lawyers)
      and exists (select 1 from core.memberships m where m.org_id = p_org and m.user_id = p_responsible)
    union
    select p_attendee where p_attendee is not null
      and exists (select 1 from core.memberships m where m.org_id = p_org and m.user_id = p_attendee)
  )
  select coalesce(array_agg(distinct user_id order by user_id) filter (where user_id is not null), '{}'::uuid[])
  from base
$$;
