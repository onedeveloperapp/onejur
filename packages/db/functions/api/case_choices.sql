-- What a case may be of, for a person of the firm at aal2 (parity CA-001, CA-083; the owner, 2026-12-05): the firm's
-- own areas and the area of each module the firm has, in the order the firm gave them, with the module's key where
-- one serves the area. An area taken out or of a module the firm lost is not offered.
drop function if exists api.case_choices();
create or replace function api.case_choices()
returns table (area_id uuid, name text, module_key text)
language sql stable security definer set search_path = ''
as $$
  select a.id, a.name, l.module_key
  from core.memberships me
  join core.firm_areas a on a.org_id = me.org_id and a.removed_at is null
  left join ref.law_areas l on l.key = a.law_area
  where me.user_id = auth.uid() and me.org_id = private.firm() and private.aal_ok()
    and (l.module_key is null
         or exists (select 1 from core.firm_modules m where m.org_id = a.org_id and m.module_key = l.module_key))
  order by a.created_at, a.name
$$;
