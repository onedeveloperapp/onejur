-- The first instant of a month in Brasília: this one (0) or the one before (-1). What the numbers of the month count
-- from, the firm's day being Brasília's.
create or replace function private.month_start(p_back int) returns timestamptz
language sql stable set search_path = ''
as $$
  select (date_trunc('month', now() at time zone 'America/Sao_Paulo') + make_interval(months => p_back))
         at time zone 'America/Sao_Paulo'
$$;
