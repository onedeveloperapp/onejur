-- Whether a meeting with a client is of an area of the Funil (D37, parity MK-081): its conversation has a card of that
-- area, open or closed. The one rule of the Funil's "Reuniões do mês" and of the Agenda's meetings cut by an area, so
-- the number and the list it opens count the same meetings.
create or replace function private.funnel_meeting_area(p_org uuid, p_conversation uuid, p_area uuid)
returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (select 1 from mkt.funnel_cards f
                 where f.org_id = p_org and f.area_id = p_area and f.conversation_id = p_conversation);
$$;
