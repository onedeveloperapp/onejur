-- The kinds of case the firm's cases are of (parity CA-083: the filter "Tipo de caso" beside the area's), the most
-- frequent first, for a person of the firm at aal2.
create or replace function api.case_types(p_area uuid)
returns table (case_type text, cases bigint)
language sql stable security definer set search_path = ''
as $$
  select c.case_type, count(*)
  from core.memberships m
  join cases.cases c on c.org_id = m.org_id
  where m.user_id = auth.uid() and m.org_id = private.firm() and private.aal_ok()
    and c.case_type is not null and (p_area is null or c.area_id = p_area)
  group by c.case_type
  order by count(*) desc, c.case_type
  limit 50
$$;
