-- The firm's people (parity ID-019), for every person of the firm: the name, the address, the role, the function and
-- since when, whether they have a registration at the bar and in which states (the setup compares them with the states
-- the firm works in), and whether they sign what OneJur prepares for the firm (core.firm_signers), with the photo they
-- gave. Colleagues read each other here, never through the profiles. The titular first, then the admins, then by
-- name. Empty without a firm or below aal2.
drop function if exists api.my_team();
create function api.my_team()
returns table (
  user_id uuid,
  display_name text,
  email text,
  role core.firm_role,
  firm_function core.firm_function,
  joined_at timestamptz,
  is_me boolean,
  registered boolean,
  bar_ufs text[],
  signs boolean,
  photo_file_id uuid
)
language sql stable security definer set search_path = ''
as $$
  select m.user_id, p.display_name, lower(u.email::text), m.role, m.firm_function, m.created_at, m.user_id = auth.uid(),
    exists (select 1 from core.bar_registrations b where b.user_id = m.user_id),
    array(select distinct b.uf from core.bar_registrations b where b.user_id = m.user_id order by b.uf),
    exists (select 1 from core.firm_signers s where s.org_id = m.org_id and s.user_id = m.user_id),
    (select f.id from docs.files f where f.id = m.photo_file_id and f.state = 'stored')
  from core.memberships m
  join core.profiles p on p.id = m.user_id
  left join auth.users u on u.id = m.user_id
  where m.org_id = private.firm() and auth.uid() is not null and private.aal_ok()
  order by case m.role when 'owner' then 0 when 'admin' then 1 else 2 end, lower(coalesce(p.display_name, '')), m.user_id
$$;
