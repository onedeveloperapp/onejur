-- The court's system a new lawsuit of a kind takes in a comarca on a day (parity TB-017, TB-A04; migration 0138): the
-- comarca's own change in force that day, else the court's row for the kind. Null where the court has no row for it.
create or replace function private.court_system_on(p_court text, p_kind text, p_comarca text, p_day date)
returns text
language sql stable security definer set search_path = ''
as $$
  select coalesce(
    (select c.system from ref.court_system_comarcas c
     where c.court = p_court and c.kind = p_kind and lower(c.comarca) = lower(btrim(coalesce(p_comarca, '')))
       and c.since <= coalesce(p_day, current_date)
     order by c.since desc
     limit 1),
    (select s.system from ref.court_systems s where s.court = p_court and s.kind = p_kind))
$$;
