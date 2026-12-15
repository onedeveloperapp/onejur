-- The people of the Time the payroll pays (an employee or an intern) who are not in a month's report (parity TR-065):
-- in the firm during the month (admitted by its end, not gone before it began) and on no line of it. For who reads the
-- books; empty for anybody else.
create or replace function api.payroll_missing(p_month date)
returns table (id uuid, name text, bond text, admitted_on text)
language sql stable security definer set search_path = ''
as $$
  select t.id, t.name, t.bond, t.admitted_on::text
  from work.team_people t
  where t.org_id = private.firm() and t.bond in ('empregado', 'estagiario')
    and (t.admitted_on is null or t.admitted_on < (date_trunc('month', p_month) + interval '1 month')::date)
    and (t.left_on is null or t.left_on >= date_trunc('month', p_month)::date)
    and not exists (
      select 1 from work.payroll_lines l join work.payroll_months m on m.id = l.month_id
      where l.team_person_id = t.id and m.org_id = t.org_id and m.month = date_trunc('month', p_month)::date)
    and auth.uid() is not null and private.aal_ok() and private.finance_reads()
  order by lower(t.name), t.id
$$;
