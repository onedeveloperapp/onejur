-- When the next reminder of a package ready with no filing is due (parity TB-082): the days of the setting after it was
-- ready, once per round, on a business day at nine in Brasília.
create or replace function private.filing_wait_due(p_ready timestamptz, p_round int) returns timestamptz
language plpgsql stable security definer set search_path = ''
as $$
declare
  v_day date := (p_ready at time zone 'America/Sao_Paulo')::date
    + coalesce(((select private.knobs()) ->> 'filing_wait_days')::int, 3) * greatest(p_round, 1);
begin
  while extract(isodow from v_day) in (6, 7) loop
    v_day := v_day + 1;
  end loop;
  return (v_day + time '09:00') at time zone 'America/Sao_Paulo';
end
$$;
