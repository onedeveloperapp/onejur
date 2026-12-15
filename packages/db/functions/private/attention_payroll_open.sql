-- The predicate of work.payroll_open (the hourly check of attention): each month of a payroll that is still open and
-- has lines, shown from the first day of the month after, with the month as a person reads it.
create or replace function private.attention_payroll_open() returns setof ops.attention_due
language sql stable security definer set search_path = ''
as $$
  select m.org_id, 'payroll_month', m.id::text, null::uuid, null::uuid,
         private.brasilia_start((m.month + interval '1 month')::date), null::timestamptz, null::timestamptz,
         jsonb_build_object('month', to_char(m.month, 'MM/YYYY')), null::core.firm_function[]
  from work.payroll_months m
  where m.status = 'open' and exists (select 1 from work.payroll_lines l where l.month_id = m.id)
$$;
