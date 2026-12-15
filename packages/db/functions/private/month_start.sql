-- The first instant of a month in Brasília: this one (0) or the one before (-1). What the numbers of the month count
-- from, the firm's day being Brasília's.
create or replace function private.month_start(p_back int) returns timestamptz
-- No SET clause, so the planner inlines it into the list and its counts (a function with one is called once per
-- row: 640 ms for the nine counts of a firm of 5,000 cases, F9's load). Every name it reads is qualified.
language sql stable
as $$
  select (date_trunc('month', now() at time zone 'America/Sao_Paulo') + make_interval(months => p_back))
         at time zone 'America/Sao_Paulo'
$$;
