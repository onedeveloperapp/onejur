-- The first moment from now a process notice may go to a person of a state (parity AT-058): within the hours of the
-- setting, in the time zone of the person's place; now when the hours hold, else the next opening.
create or replace function private.notice_slot(p_uf text) returns timestamptz
language plpgsql stable set search_path = ''
as $$
declare
  v_zone text := private.uf_zone(p_uf);
  v_from int := coalesce(((select private.knobs()) -> 'notices' ->> 'from_hour')::int, 8);
  v_until int := coalesce(((select private.knobs()) -> 'notices' ->> 'until_hour')::int, 20);
  v_local timestamp := now() at time zone v_zone;
begin
  if extract(hour from v_local) >= v_from and extract(hour from v_local) < v_until then
    return now();
  end if;
  if extract(hour from v_local) < v_from then
    return (date_trunc('day', v_local) + make_interval(hours => v_from)) at time zone v_zone;
  end if;
  return (date_trunc('day', v_local) + interval '1 day' + make_interval(hours => v_from)) at time zone v_zone;
end
$$;
