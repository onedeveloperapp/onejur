-- What the pages of the Equipe ask of who reads (parity TR-058, TR-059): whether they manage the team, decide for the
-- firm and at which level they read the books (the tab of the payroll shows to who decides or reads them), today in
-- Brasília, and the Time's numbers, counted here so they match their lists: who works in the firm now, the open
-- invitations (counted for who manages the team only) and the admissions going on (admitted to use OneJur and not in
-- it yet, or with a day of admission still to come); and whether they see the tab of the vacancies (who manages the
-- selection, private.manages_hiring, or who interviews for a vacancy not closed). One row at aal2 in a firm, none
-- otherwise.
drop function if exists api.team_frame();
create function api.team_frame()
returns table (
  manages boolean,
  decides boolean,
  books text,
  today text,
  people integer,
  invitations integer,
  admissions integer,
  gone integer,
  hiring boolean
)
language sql stable security definer set search_path = ''
as $$
  with me as (
    select private.firm() as firm, private.team_manages() as manages, private.brasilia_today() as today
    where auth.uid() is not null and private.aal_ok() and private.firm() is not null
  )
  select me.manages, private.decides(), private.finance_level(), me.today::text,
    ((select count(*) from work.team_people t
      where t.org_id = me.firm and (t.left_on is null or t.left_on > me.today))
     + (select count(*) from core.memberships m
        where m.org_id = me.firm
          and not exists (select 1 from work.team_people t where t.org_id = m.org_id and t.user_id = m.user_id)))::int,
    case when me.manages then (select count(*)::int from core.invitations i
      where i.org_id = me.firm and i.kind = 'join' and i.accepted_at is null and i.revoked_at is null
        and i.expires_at > now()) else 0 end,
    (select count(*)::int from work.team_people t
     where t.org_id = me.firm and t.left_on is null
       and (t.admitted_on > me.today or (t.user_id is null and t.email is not null))),
    (select count(*)::int from work.team_people t
     where t.org_id = me.firm and t.left_on <= me.today),
    private.manages_hiring() or exists (
      select 1 from work.vacancy_interviewers i
      join work.vacancies v on v.id = i.vacancy_id and v.org_id = i.org_id
      where i.org_id = me.firm and i.user_id = auth.uid() and v.status <> 'closed')
  from me
$$;
