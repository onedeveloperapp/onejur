-- A month of the payroll is read only by who reads the books (parity TR-065; FI-A19: the salary only to who decides for
-- the firm and who reads the books): a restrictive policy beside the generated firm and second-factor ones, evaluated
-- once per query. Nobody writes it: every write is a command of api or the reading's apply.
drop policy if exists payroll_books on work.payroll_months;
create policy payroll_books on work.payroll_months as restrictive to authenticated
  using ((select private.finance_reads()));
