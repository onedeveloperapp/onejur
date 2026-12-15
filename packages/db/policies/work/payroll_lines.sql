-- The lines of the payroll, with each person's values, are read only by who reads the books (parity TR-065; FI-A19): a
-- restrictive policy beside the generated firm and second-factor ones, evaluated once per query. Never on the Time.
drop policy if exists payroll_books on work.payroll_lines;
create policy payroll_books on work.payroll_lines as restrictive to authenticated
  using ((select private.finance_reads()));
