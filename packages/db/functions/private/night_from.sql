-- Where the night began (parity TR-002): 19h of Brasília of the last business day (Monday to Friday) before today.
create or replace function private.night_from() returns timestamptz
language sql stable security definer set search_path = ''
as $$
  select (d + time '19:00') at time zone 'America/Sao_Paulo'
  from (select (private.brasilia_today() - case extract(isodow from private.brasilia_today())::int
                                             when 1 then 3 when 7 then 2 else 1 end) as d) x
$$;
