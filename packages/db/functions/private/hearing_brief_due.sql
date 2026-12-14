-- When a hearing's guide is written (parity TB-051): two business days before it, at eight in Brasília (a hearing kept
-- closer than that is already due).
create or replace function private.hearing_brief_due(p_starts_at timestamptz) returns timestamptz
language plpgsql stable security definer set search_path = ''
as $$
declare
  v_day date := (p_starts_at at time zone 'America/Sao_Paulo')::date;
  v_left int := 2;
begin
  while v_left > 0 loop
    v_day := v_day - 1;
    if extract(isodow from v_day) < 6 then
      v_left := v_left - 1;
    end if;
  end loop;
  return (v_day + time '08:00') at time zone 'America/Sao_Paulo';
end
$$;
