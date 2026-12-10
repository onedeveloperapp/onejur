-- The firm's people (parity ID-019), for every person of the firm: the name, the address, the role, the function and
-- since when. Colleagues read each other here, never through the profiles. The titular first, then the admins, then
-- by name. Empty without a firm or below aal2.
create or replace function api.my_team()
returns table (
  user_id uuid,
  display_name text,
  email text,
  role core.firm_role,
  firm_function core.firm_function,
  joined_at timestamptz,
  is_me boolean
)
language sql stable security definer set search_path = ''
as $$
  select m.user_id, p.display_name, lower(u.email::text), m.role, m.firm_function, m.created_at, m.user_id = auth.uid()
  from core.memberships m
  join core.profiles p on p.id = m.user_id
  left join auth.users u on u.id = m.user_id
  where m.org_id = private.firm() and auth.uid() is not null and private.aal_ok()
  order by case m.role when 'owner' then 0 when 'admin' then 1 else 2 end, lower(coalesce(p.display_name, '')), m.user_id
$$;
