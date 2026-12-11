-- What the welcome says (the notice core.welcome, whose subject is the person): their address, the firm they are in and
-- whether they founded it, while they are in one.
create or replace function worker.welcome_email(p_person uuid)
returns table (email text, firm_name text, founded boolean)
language sql stable security definer set search_path = ''
as $$
  select u.email, f.name, f.created_by = u.id
  from auth.users u
  join core.memberships m on m.user_id = u.id
  join core.firms f on f.id = m.org_id
  where u.id = p_person
$$;
