-- The lines of a month of the payroll (parity TR-065), for who reads the books: each name of the report with the person
-- of the Time it is of (their name, bond and cost centre), the CPF the report gave, the four values, the values OneJur
-- read that nobody wrote over, and whether a person set it aside; in the report's order. Empty for anybody else.
create or replace function api.payroll_lines(p_month date)
returns table (
  id uuid,
  report_name text,
  report_cpf text,
  person_id uuid,
  person text,
  bond text,
  cost_center text,
  gross_cents bigint,
  charges_cents bigint,
  benefits_cents bigint,
  net_cents bigint,
  read_fields text[],
  set_aside boolean
)
language sql stable security definer set search_path = ''
as $$
  select l.id, l.report_name, l.report_cpf, l.team_person_id, t.name, t.bond, cc.name, l.gross_cents, l.charges_cents,
         l.benefits_cents, l.net_cents, l.read_fields, l.set_aside_at is not null
  from work.payroll_months m
  join work.payroll_lines l on l.month_id = m.id
  left join work.team_people t on t.id = l.team_person_id
  left join fin.cost_centers cc on cc.id = t.cost_center_id
  where m.org_id = private.firm() and m.month = date_trunc('month', p_month)::date
    and auth.uid() is not null and private.aal_ok() and private.finance_reads()
  order by l.position, l.id
$$;
