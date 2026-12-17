-- The firm's leads of a span (parity MK-A13, MK-A16): the cards of the Funil opened in it, in an area of the firm's own
-- or of a module the firm has. The one rule of every count of leads, so the Hoje's number, the Funil's month (its top,
-- its origins and how far its leads reached) and Resultados count the same cards.
create or replace function private.funnel_leads(p_firm uuid, p_from timestamptz, p_to timestamptz)
returns setof mkt.funnel_cards
language sql stable security definer set search_path = ''
as $$
  select f.* from mkt.funnel_cards f
  join core.firm_areas a on a.id = f.area_id
  left join ref.law_areas l on l.key = a.law_area
  where f.org_id = p_firm and f.created_at >= p_from and f.created_at < p_to
    and (l.module_key is null
         or exists (select 1 from core.firm_modules m where m.org_id = p_firm and m.module_key = l.module_key))
$$;
