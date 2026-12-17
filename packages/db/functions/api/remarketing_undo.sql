-- A person takes back the loss OneJur recorded for a silence (parity MK-016, MK-018), on the board or in the
-- conversation: the card comes back to its stage, and the remarketing of that silence is over (kept); the person's
-- next message starts a new one. Not when the conversation already has another card open in the area. Never in a
-- support visit. The card says it at once, with the stage it came back to (the conversation's thread says it too,
-- atendimento-19); the worker reads it again in a moment by the rule. Returns what it did.
create or replace function api.remarketing_undo(p_card uuid) returns text
language plpgsql volatile security definer set search_path = ''
as $$
declare
  firm uuid := private.funnel_actor();
  card mkt.funnel_cards;
begin
  select * into card from mkt.funnel_cards f where f.id = p_card and f.org_id = firm for update;
  if not found then
    raise exception 'card_not_found' using errcode = 'P0002';
  end if;
  if card.outcome is distinct from 'lost' or card.followup_state is distinct from 'lost' then
    raise exception 'loss_not_undoable' using errcode = '22023';
  end if;
  if exists (select 1 from mkt.funnel_cards f where f.area_id = card.area_id and f.conversation_id = card.conversation_id
             and f.outcome is null and f.id <> card.id) then
    raise exception 'card_open_again' using errcode = '22023';
  end if;
  update mkt.funnel_cards
  set outcome = null, lost_reason = null, lost_reason_id = null, closed_at = null, followup_state = 'kept',
      updated_at = now()
  where id = card.id;
  perform private.record_event('funnel_card', card.id::text, firm, 'remarketing.undone',
    jsonb_build_object('stage', card.stage_id));
  perform private.record_audit('mkt.remarketing_undone', firm, 'funnel_card', card.id::text,
    jsonb_build_object('reason', card.lost_reason));
  perform private.followup_card_due(card.id);
  return 'undone';
end
$$;
