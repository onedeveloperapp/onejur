-- The months of the payroll the firm opened (parity TR-065, TR-066), for who reads the books: each with its state, its
-- lines, the day of pay, the total and who closed it, newest first, the last 24. Empty for anybody else.
create or replace function api.payroll_months()
returns table (month text, status text, lines integer, pay_on text, total_cents bigint, closed_at timestamptz,
               closed_by text)
language sql stable security definer set search_path = ''
as $$
  select m.month::text, m.status, (select count(*)::int from work.payroll_lines l where l.month_id = m.id),
         m.pay_on::text, m.total_cents, m.closed_at, p.display_name
  from work.payroll_months m
  left join core.profiles p on p.id = m.closed_by
  where m.org_id = private.firm() and auth.uid() is not null and private.aal_ok() and private.finance_reads()
  order by m.month desc
  limit 24
$$;
