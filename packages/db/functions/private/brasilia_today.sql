-- Today in Brasília.
create or replace function private.brasilia_today() returns date
language sql stable
as $$
  select (now() at time zone 'America/Sao_Paulo')::date
$$;
