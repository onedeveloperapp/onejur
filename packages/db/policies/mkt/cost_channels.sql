-- The channel of each cost of marketing is read only at the level that reads the books (MK-037; FI-001): a restrictive
-- policy beside the generated firm and second-factor ones, evaluated once per query. Nobody writes it directly: every
-- write is a command of api or a function of the worker.
drop policy if exists books_level on mkt.cost_channels;
create policy books_level on mkt.cost_channels as restrictive to authenticated
  using ((select private.finance_reads()));
