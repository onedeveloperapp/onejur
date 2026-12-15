-- The person of the Time a line of the accountant's report is of (parity TR-065): by the CPF, else by the whole name
-- when one person of the Time has it; else none, and the line asks.
create or replace function private.payroll_person_of(p_org uuid, p_cpf text, p_name text) returns uuid
language sql stable security definer set search_path = ''
as $$
  select coalesce(
    (select t.id from work.team_people t
     where t.org_id = p_org and p_cpf is not null and t.cpf = p_cpf
     order by t.left_on nulls first, t.created_at limit 1),
    (select min(t.id::text)::uuid from work.team_people t
     where t.org_id = p_org and private.payroll_name_key(t.name) = private.payroll_name_key(p_name)
     having count(*) = 1)
  )
$$;
