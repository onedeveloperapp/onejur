-- Whether an area is one of the firm's own (parity ID-036): of the firm, not taken out, and served by no module (an
-- area of law OneJur knows with no module, or one the firm named). A module's area is set up in the module's own
-- setup, never by a script.
create or replace function private.own_area(p_org uuid, p_area uuid) returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1 from core.firm_areas a
    left join ref.law_areas l on l.key = a.law_area
    where a.id = p_area and a.org_id = p_org and a.removed_at is null and l.module_key is null
  )
$$;
