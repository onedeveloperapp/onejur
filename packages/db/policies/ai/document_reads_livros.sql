-- What OneJur read of a document of the books (the reading finance_document: values, days, who receives) is read only
-- by who reads the books (FI-010): a restrictive policy beside the generated ones, evaluated once per query.
drop policy if exists books_readings on ai.document_reads;
create policy books_readings on ai.document_reads as restrictive to authenticated
  using (reading <> 'finance_document' or (select private.finance_reads()));
