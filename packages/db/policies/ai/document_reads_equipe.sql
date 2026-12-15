-- What OneJur read of the document of an admission (a name, a CPF) is read only by who manages the team, and of the
-- accountant's report (names, CPFs and values) only by who reads the books (parity TR-061, TR-065): a restrictive policy
-- beside the generated ones, evaluated once per query.
drop policy if exists team_readings on ai.document_reads;
create policy team_readings on ai.document_reads as restrictive to authenticated
  using ((reading <> 'admission' or (select private.team_manages()))
         and (reading <> 'payroll' or (select private.finance_reads())));
