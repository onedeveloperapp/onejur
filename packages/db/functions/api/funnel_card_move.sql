-- A person moves a card to a stage of its area (parity MK-004): never a card whose case opened (a card gets to "Caso
-- aberto" only when the case opens); a lost card moved comes back, unless the conversation already has another card
-- open in the area. From then on OneJur leaves the card with them. Never in a support visit. Returns what it did.
create or replace function api.funnel_card_move(p_card uuid, p_stage uuid) returns text
language plpgsql volatile security definer set search_path = ''
as $$
declare
  firm uuid := private.funnel_actor();
  card mkt.funnel_cards;
  v_stage mkt.funnel_stages;
begin
  select * into card from mkt.funnel_cards f where f.id = p_card and f.org_id = firm for update;
  if not found then
    raise exception 'card_not_found' using errcode = 'P0002';
  end if;
  if card.outcome = 'won' then
    raise exception 'case_opened' using errcode = '22023';
  end if;
  select * into v_stage from mkt.funnel_stages s where s.id = p_stage and s.area_id = card.area_id and s.removed_at is null;
  if not found then
    raise exception 'stage_not_found' using errcode = 'P0002';
  end if;
  if card.outcome is null and v_stage.id = card.stage_id then
    return 'unchanged';
  end if;
  if card.outcome = 'lost' then
    if exists (select 1 from mkt.funnel_cards f where f.area_id = card.area_id and f.conversation_id = card.conversation_id
               and f.outcome is null and f.id <> card.id) then
      raise exception 'card_open_again' using errcode = '22023';
    end if;
    update mkt.funnel_cards
    set outcome = null, lost_reason = null, lost_reason_id = null, closed_at = null, updated_at = now()
    where id = card.id;
    perform private.record_event('funnel_card', card.id::text, firm, 'funnel.reopened', jsonb_build_object('to', v_stage.id));
  end if;
  update mkt.funnel_cards set held_by_person = true where id = card.id;
  perform private.funnel_card_moved(card.id, v_stage.id, case when card.outcome = 'lost' then 'reopen' else 'person' end);
  perform private.record_audit('mkt.funnel_card_moved', firm, 'funnel_card', card.id::text,
    jsonb_build_object('from', card.stage_id, 'to', v_stage.id, 'reopened', card.outcome = 'lost'));
  return case when card.outcome = 'lost' then 'reopened' else 'moved' end;
end
$$;
