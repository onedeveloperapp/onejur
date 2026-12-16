-- The area of the firm's own whose Funil a person reads (parity MK-008): the one asked for, while it has a board; else
-- the first by name, never an empty page. The board, the month's funnel and the stages' panel pick it the same way.
create or replace function private.funnel_area_of(p_firm uuid, p_area uuid) returns core.firm_areas
language sql stable security definer set search_path = ''
as $$
  select x.* from core.firm_areas x
  where x.org_id = p_firm and x.removed_at is null
    and exists (select 1 from mkt.funnel_stages s where s.area_id = x.id and s.removed_at is null)
  order by (x.id = p_area) desc nulls last, lower(x.name), x.id
  limit 1
$$;
