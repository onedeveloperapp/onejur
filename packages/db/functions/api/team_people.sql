-- The firm's Time (parity TR-059), for every person of the firm: each person who works in it, with an account or
-- without one, the bond that says where the pay goes, the role's title, the cost centre of the books, the day of
-- admission and the exit, whether the account is in the firm now and until when an invitation waits for them; a member
-- the Time has no row of yet comes as one with no bond. The CPF, the document of the admission and the reason of an
-- exit only to who manages the team (private.team_manages). Never a salary. Who is in the firm first, then by name.
-- Empty without a firm or below aal2.
create or replace function api.team_people()
returns table (
  id uuid,
  user_id uuid,
  name text,
  email text,
  job_title text,
  bond text,
  cost_center_id uuid,
  cost_center text,
  admitted_on text,
  left_on text,
  left_kind text,
  left_reason text,
  cpf text,
  file_id uuid,
  member boolean,
  access_ended_at timestamptz,
  invitation_until timestamptz
)
language sql stable security definer set search_path = ''
as $$
  with me as (
    select private.firm() as firm, private.team_manages() as manages, private.brasilia_today() as today
    where auth.uid() is not null and private.aal_ok()
  ),
  rows as (
    select t.id, t.user_id,
      coalesce(case when m.user_id is not null then nullif(btrim(p.display_name), '') end, t.name) as name,
      t.email, t.job_title, t.bond, t.cost_center_id, cc.name as cost_center, t.admitted_on, t.left_on, t.left_kind,
      case when me.manages then t.left_reason end as left_reason,
      case when me.manages then t.cpf end as cpf,
      case when me.manages then t.file_id end as file_id,
      m.user_id is not null as member, t.access_ended_at,
      (select max(i.expires_at) from core.invitations i
       where i.org_id = t.org_id and i.kind = 'join' and t.user_id is null and t.email is not null and i.email = t.email
         and i.accepted_at is null and i.revoked_at is null and i.expires_at > now()) as invitation_until,
      me.today
    from me
    join work.team_people t on t.org_id = me.firm
    left join core.memberships m on m.org_id = t.org_id and m.user_id = t.user_id
    left join core.profiles p on p.id = t.user_id
    left join fin.cost_centers cc on cc.id = t.cost_center_id and cc.org_id = t.org_id
    union all
    select null::uuid, m.user_id, private.team_name_of(p.display_name, lower(u.email::text)), lower(u.email::text),
      null, case when m.firm_function = 'socio' then 'socio' end, null::uuid, null, null::date, null::date, null,
      null, null, null::uuid, true, null::timestamptz, null::timestamptz, me.today
    from me
    join core.memberships m on m.org_id = me.firm
    join core.profiles p on p.id = m.user_id
    left join auth.users u on u.id = m.user_id
    where not exists (select 1 from work.team_people t where t.org_id = m.org_id and t.user_id = m.user_id)
  )
  select r.id, r.user_id, r.name, r.email, r.job_title, r.bond, r.cost_center_id, r.cost_center, r.admitted_on::text,
         r.left_on::text, r.left_kind, r.left_reason, r.cpf, r.file_id, r.member, r.access_ended_at, r.invitation_until
  from rows r
  order by coalesce(r.left_on <= r.today, false), lower(r.name), r.id
$$;
