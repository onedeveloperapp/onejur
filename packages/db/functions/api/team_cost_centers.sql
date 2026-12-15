-- The cost centres of the books a person of the team may be given (parity TR-059, TR-062), for who manages the team:
-- the firm's centres not archived, by name. Empty for anybody else, and while the books have none.
create or replace function api.team_cost_centers()
returns table (id uuid, name text)
language sql stable security definer set search_path = ''
as $$
  select c.id, c.name from fin.cost_centers c
  where c.org_id = private.firm() and c.archived_at is null
    and auth.uid() is not null and private.aal_ok() and private.team_manages()
  order by lower(c.name), c.id
$$;
