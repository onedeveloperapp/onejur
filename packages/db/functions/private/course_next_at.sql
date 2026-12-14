-- When a lawsuit's course is read next (parity TB-061): the days of the setting after now; for TJGO's Projudi, inside
-- its night window (from 22h to 6h in Brasília), out of courtesy to the court's public service.
create or replace function private.course_next_at(p_source text, p_days int) returns timestamptz
language plpgsql stable security definer set search_path = ''
as $$
declare
  v_at timestamptz := now() + make_interval(days => greatest(coalesce(p_days, 7), 1));
  v_local timestamp := v_at at time zone 'America/Sao_Paulo';
begin
  if p_source is distinct from 'projudi' then
    return v_at;
  end if;
  if extract(hour from v_local) >= 22 or extract(hour from v_local) < 5 then
    return v_at;
  end if;
  return (date_trunc('day', v_local) + interval '23 hours') at time zone 'America/Sao_Paulo';
end
$$;
