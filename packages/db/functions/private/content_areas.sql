-- The areas whose questions become pieces of the Conteúdo (parity MK-039): the firm's areas in use that it chose, or
-- all of them when it chose none, each with the module it comes from (null for the firm's own).
create or replace function private.content_areas(p_org uuid)
returns table (area_id uuid, name text, module_key text)
language sql stable security definer set search_path = ''
as $$
  select a.id, a.name, l.module_key
  from core.firm_areas a
  left join ref.law_areas l on l.key = a.law_area
  where a.org_id = p_org and a.removed_at is null
    and coalesce((select s.area_ids is null or a.id = any (s.area_ids) from mkt.settings s where s.org_id = p_org),
                 true)
$$;
