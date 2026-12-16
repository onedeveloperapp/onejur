-- A person takes or turns down the move OneJur suggested where the firm wants a person to decide (parity MK-004):
-- taken, the card moves with the excerpt OneJur read, counted as OneJur's work a person confirmed, and stays with the
-- person; turned down, OneJur does not read the card into that stage again. Never in a support visit. Returns what it
-- did.
create or replace function api.funnel_suggestion_answer(p_card uuid, p_accept boolean) returns text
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
  if card.suggested_stage_id is null or card.outcome is not null
     or not exists (select 1 from mkt.funnel_stages s where s.id = card.suggested_stage_id and s.removed_at is null) then
    raise exception 'nothing_to_answer' using errcode = '22023';
  end if;
  if coalesce(p_accept, false) then
    perform private.record_work('mkt.card_moved', firm, null, 'funnel_card', card.id::text, true);
    perform private.funnel_card_moved(card.id, card.suggested_stage_id, 'suggestion', card.suggested_excerpt);
    update mkt.funnel_cards set held_by_person = true where id = card.id;
  else
    update mkt.funnel_cards
    set refused_stage_id = suggested_stage_id, suggested_stage_id = null, suggested_excerpt = null, suggested_at = null,
        updated_at = now()
    where id = card.id;
    perform private.attention_close('mkt.funnel_suggestion', firm, 'funnel_card', card.id::text);
    perform private.record_event('funnel_card', card.id::text, firm, 'funnel.dismissed',
      jsonb_build_object('to', card.suggested_stage_id));
  end if;
  perform private.record_audit('mkt.funnel_suggestion_answered', firm, 'funnel_card', card.id::text,
    jsonb_build_object('accepted', coalesce(p_accept, false)));
  return case when coalesce(p_accept, false) then 'moved' else 'dismissed' end;
end
$$;
