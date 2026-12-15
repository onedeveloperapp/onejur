-- The document of an admission (purpose team) is opened only by who manages the team, and the accountant's report of a
-- payroll (purpose payroll) only by who reads the books (parity TR-061, TR-065): a restrictive policy beside the
-- generated ones, evaluated once per query.
drop policy if exists team_files on docs.files;
create policy team_files on docs.files as restrictive to authenticated
  using ((purpose <> 'team' or (select private.team_manages()))
         and (purpose <> 'payroll' or (select private.finance_reads())));
