-- A card ends (parity MK-001, MK-004, MK-016), with the card locked by the caller: "Caso aberto" with its case, or
-- "Perdido" with the reason (the platform's, the firm's own, or OneJur's record's). Whether a person of the team wrote
-- while it was open is settled now; the suggestion that waited goes; the card's timeline says it, with what the caller
-- adds (the Remarketing says the loss was its own, after how many messages). A case opened comes by the channel of the
-- first card that became it. Returns the card as it is now.
drop function if exists private.funnel_card_ended(uuid, text, uuid, text, uuid);
create or replace function private.funnel_card_ended(p_card uuid, p_outcome text, p_case uuid, p_reason text,
  p_reason_id uuid, p_detail jsonb default '{}'::jsonb) returns mkt.funnel_cards
language plpgsql volatile security definer set search_path = ''
as $$
declare
  card mkt.funnel_cards;
begin
  if p_outcome not in ('won', 'lost') or (p_outcome = 'won' and p_case is null)
     or (p_outcome = 'lost' and nullif(btrim(coalesce(p_reason, '')), '') is null) then
    raise exception 'funnel_end_invalid' using errcode = '22023';
  end if;
  update mkt.funnel_cards f
  set outcome = p_outcome, closed_at = now(),
      case_id = case when p_outcome = 'won' then p_case end,
      lost_reason = case when p_outcome = 'lost' then left(btrim(p_reason), 120) end,
      lost_reason_id = case when p_outcome = 'lost' then p_reason_id end,
      qualified_at = case when p_outcome = 'won' then coalesce(f.qualified_at, now()) else f.qualified_at end,
      person_wrote_at = coalesce(f.person_wrote_at,
        (select min(m.created_at) from msg.messages m
         where m.conversation_id = f.conversation_id and m.direction = 'out' and m.author in ('person', 'phone')
           and m.created_at >= f.opened_at)),
      suggested_stage_id = null, suggested_excerpt = null, suggested_at = null, updated_at = now()
  where f.id = p_card
  returning * into card;
  -- The case comes by the channel of the first card that became it (MK-036, MK-A13).
  if p_outcome = 'won' then
    update cases.cases c
    set channel = (select f.origin from mkt.funnel_cards f where f.case_id = p_case order by f.created_at, f.id limit 1)
    where c.id = p_case
      and c.channel is distinct from (select f.origin from mkt.funnel_cards f where f.case_id = p_case
                                      order by f.created_at, f.id limit 1);
  end if;
  perform private.attention_close('mkt.funnel_suggestion', card.org_id, 'funnel_card', card.id::text);
  perform private.record_event('funnel_card', card.id::text, card.org_id,
    case p_outcome when 'won' then 'funnel.won' else 'funnel.lost' end,
    coalesce(p_detail, '{}'::jsonb)
      || jsonb_strip_nulls(jsonb_build_object('case', card.case_id, 'reason', card.lost_reason, 'from', card.stage_id)));
  perform private.followup_card_due(card.id);
  return card;
end
$$;
