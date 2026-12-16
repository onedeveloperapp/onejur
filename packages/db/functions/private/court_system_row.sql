-- The court's row for a system (parity TB-072, TB-A04): what a package of that system reads, its limits and whether it
-- signs the files. The row of the lawsuit's own kind first, else the court's other row of the same system, as a
-- small-claims lawsuit of a comarca already on the system of the court's civil courts reads theirs. None where the court
-- has no row of the system.
create or replace function private.court_system_row(p_court text, p_kind text, p_system text)
returns setof ref.court_systems
language sql stable security definer set search_path = ''
as $$
  select s.* from ref.court_systems s
  where s.court = p_court and s.system = p_system
  order by (s.kind = p_kind) desc, s.kind
  limit 1
$$;
