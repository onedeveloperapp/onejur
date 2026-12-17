-- Something the Remarketing reads of a conversation changed (parity MK-015, MK-016): a message of the person or of the
-- firm, a person who took the conversation or gave it back, a card the Funil opened, moved or ended. First the card
-- OneJur lost for a silence comes back when the person wrote after the loss, as the rule remarketing-v1 said of it when
-- it stored the state lost, unless another card of the area is open: before OneJur's turn reads the message, so the
-- turn finds the card open and the Funil follows it again. Then each card of the conversation the rule still reads (open,
-- or lost by OneJur) is marked due and looked at again (mkt.followup_settle). The card's timeline says the stage it came
-- back to, which the conversation's thread says too (atendimento-19). Returns how many came back.
create or replace function private.followup_due(p_conversation uuid) returns int
language plpgsql volatile security definer set search_path = ''
as $$
declare
  c msg.conversations;
  card mkt.funnel_cards;
  v_back int := 0;
begin
  select * into c from msg.conversations x where x.id = p_conversation;
  if not found then
    return 0;
  end if;
  for card in
    select f.* from mkt.funnel_cards f
    where f.conversation_id = c.id and f.outcome = 'lost' and f.followup_state = 'lost'
      and c.last_inbound_at > f.closed_at
      -- What the rule stored holds only while no person acted on the card after the loss: such an act keeps it lost.
      and not exists (select 1 from ops.entity_events e where e.entity_type = 'funnel_card'
                        and e.entity_id = f.id::text and e.org_id = f.org_id and e.actor_type = 'person'
                        and e.at >= f.closed_at)
      and not exists (select 1 from mkt.funnel_cards o where o.area_id = f.area_id and o.conversation_id = f.conversation_id
                        and o.outcome is null)
    order by f.closed_at desc
    for update
  loop
    -- One per area: a second lost card of the same area stays lost once the first came back.
    continue when exists (select 1 from mkt.funnel_cards o where o.area_id = card.area_id
                            and o.conversation_id = card.conversation_id and o.outcome is null);
    update mkt.funnel_cards
    set outcome = null, lost_reason = null, lost_reason_id = null, closed_at = null, updated_at = now()
    where id = card.id;
    perform private.record_event('funnel_card', card.id::text, card.org_id, 'funnel.reopened',
      jsonb_build_object('by', 'remarketing', 'stage', card.stage_id));
    v_back := v_back + 1;
  end loop;
  perform private.followup_card_due(f.id) from mkt.funnel_cards f
  where f.conversation_id = c.id and (f.outcome is null or f.followup_state = 'lost');
  return v_back;
end
$$;
