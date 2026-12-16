-- What OneJur read in a card's conversation with the firm's own stages (mkt.funnel_read; parity MK-003): a stage ahead
-- of the card, with the excerpt that shows it, moved at once (in what OneJur did, undone in one click), or a suggestion
-- that waits for a person where the firm wants one to decide (move_funnel_card in approval). A reading of nothing only
-- marks how far OneJur read. Returns what it did.
create or replace function worker.funnel_reading(p_card uuid, p_stage uuid, p_excerpt text, p_until timestamptz)
returns text
language plpgsql volatile security definer set search_path = ''
as $$
declare
  card mkt.funnel_cards;
  v_stage mkt.funnel_stages;
  v_excerpt text := left(nullif(btrim(regexp_replace(coalesce(p_excerpt, ''), '\s+', ' ', 'g')), ''), 400);
  v_work bigint;
begin
  select * into card from mkt.funnel_cards f where f.id = p_card for update;
  if card.id is null then
    return 'gone';
  end if;
  if p_until is not null then
    update mkt.funnel_cards set read_until = greatest(coalesce(read_until, p_until), p_until)
    where id = card.id returning * into card;
  end if;
  if p_stage is null then
    return 'read';
  end if;
  if card.outcome is not null or card.held_by_person then
    return 'not_ours';
  end if;
  select s.* into v_stage from mkt.funnel_stages s join mkt.funnel_stages cur on cur.id = card.stage_id
  where s.id = p_stage and s.area_id = card.area_id and s.removed_at is null and s.key is null
    and s.position > cur.position and s.id is distinct from card.refused_stage_id;
  if v_stage.id is null or v_excerpt is null then
    return 'not_ahead';
  end if;
  if (private.autonomy_mode(card.org_id, 'move_funnel_card')).mode = 'approval' then
    update mkt.funnel_cards
    set suggested_stage_id = v_stage.id, suggested_excerpt = v_excerpt, suggested_at = now(), updated_at = now()
    where id = card.id;
    perform private.attention_open('mkt.funnel_suggestion', card.org_id, 'funnel_card', card.id::text, null, null, null,
      null, null, jsonb_build_object('area', card.area_id));
    perform private.record_event('funnel_card', card.id::text, card.org_id, 'funnel.suggested',
      jsonb_build_object('from', card.stage_id, 'to', v_stage.id, 'excerpt', v_excerpt));
    return 'suggested';
  end if;
  v_work := private.record_work('mkt.card_moved', card.org_id, null, 'funnel_card', card.id::text);
  perform private.funnel_card_moved(card.id, v_stage.id, 'reading', v_excerpt, v_work);
  return 'moved';
end
$$;
