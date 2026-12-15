-- A document of the books (purpose books: a bill's, an entry's) is opened only by who reads the books (FI-032; the
-- lesson of ONE's 0153): a restrictive policy beside the generated firm and second-factor ones, so the short signed
-- address of a file (/api/arquivos) is given to nobody else, evaluated once per query.
drop policy if exists books_files on docs.files;
create policy books_files on docs.files as restrictive to authenticated
  using (purpose <> 'books' or (select private.finance_reads()));
