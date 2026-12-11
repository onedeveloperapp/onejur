-- The instant a day starts in Brasília, which has kept -03:00 all year since 2019: the days of the subscription (a
-- charge's due day, the end of the paid time) are Brasília's.
create or replace function private.brasilia_start(p_day date) returns timestamptz
language sql stable
as $$
  select p_day::timestamp at time zone 'America/Sao_Paulo'
$$;
