-- The people of the Time a name of the report may be given to (parity TR-065, "É uma pessoa do Time"): who works in the
-- firm now or left it this year, by name. For who reads the books; empty for anybody else.
create or replace function api.payroll_people()
returns table (id uuid, name text)
language sql stable security definer set search_path = ''
as $$
  select t.id, t.name from work.team_people t
  where t.org_id = private.firm() and (t.left_on is null or t.left_on >= private.brasilia_today() - 366)
    and auth.uid() is not null and private.aal_ok() and private.finance_reads()
  order by lower(t.name), t.id
$$;
