-- What the vacancy's panel offers who manages the selection (parity TR-067): the people of the firm who may interview,
-- by name, and the books' cost centres in use (their names only: a cost centre is chosen here by who may not read the
-- books). Empty to anybody else.
drop function if exists api.hiring_choices();
create function api.hiring_choices()
returns table (kind text, id uuid, name text)
language sql stable security definer set search_path = ''
as $$
  select 'person', m.user_id, coalesce(nullif(btrim(p.display_name), ''), lower(u.email::text))
  from core.memberships m
  join core.profiles p on p.id = m.user_id
  left join auth.users u on u.id = m.user_id
  where m.org_id = private.firm() and private.aal_ok() and private.manages_hiring()
  union all
  select 'cost_center', cc.id, cc.name
  from fin.cost_centers cc
  where cc.org_id = private.firm() and cc.archived_at is null and private.aal_ok() and private.manages_hiring()
  order by 1, 3
$$;
