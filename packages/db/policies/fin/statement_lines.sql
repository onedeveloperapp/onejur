-- The books are read only at the level that reads them (FI-001; docs/PLANO.md 4.2): a restrictive policy beside the
-- generated firm and second-factor ones, evaluated once per query. Nobody writes a table of the books: every write is
-- a command of api or a function of the worker.
drop policy if exists books_level on fin.statement_lines;
create policy books_level on fin.statement_lines as restrictive to authenticated
  using ((select private.finance_reads()));
