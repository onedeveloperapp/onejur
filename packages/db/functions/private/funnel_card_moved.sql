-- A card goes to a stage of its area (parity MK-003, MK-004), with the card locked by the caller (the worker or a
-- command, in its transaction): where it stands and since when; the furthest stage it reached, which the month's funnel
-- counts, with the one before, which an undo gives back; when it qualified; the last move, by whom (null: OneJur), how,
-- from where, with the excerpt OneJur read and its line in what OneJur did. A suggestion that waited is answered by any
-- move. The card's timeline says it. Returns the card as it is now.
create or replace function private.funnel_card_moved(p_card uuid, p_stage uuid, p_how text, p_excerpt text default null,
  p_work bigint default null) returns mkt.funnel_cards
language plpgsql volatile security definer set search_path = ''
as $$
declare
  card mkt.funnel_cards;
  v_to mkt.funnel_stages;
  v_far mkt.funnel_stages;
begin
  select * into card from mkt.funnel_cards f where f.id = p_card;
  select * into v_to from mkt.funnel_stages s where s.id = p_stage and s.area_id = card.area_id;
  if card.id is null or v_to.id is null then
    raise exception 'funnel_stage_invalid' using errcode = '22023';
  end if;
  select * into v_far from mkt.funnel_stages s where s.id = card.furthest_stage_id;
  update mkt.funnel_cards f
  set stage_id = v_to.id, stage_at = now(),
      furthest_before = f.furthest_stage_id,
      furthest_stage_id = case when v_far.removed_at is not null or v_to.position > v_far.position
                               then v_to.id else f.furthest_stage_id end,
      qualified_at = coalesce(f.qualified_at, case when private.funnel_stage_qualifies(v_to.id) then now() end),
      moved_at = now(), moved_by = auth.uid(), moved_how = p_how, moved_from = f.stage_id,
      moved_excerpt = left(nullif(btrim(regexp_replace(coalesce(p_excerpt, ''), '\s+', ' ', 'g')), ''), 400),
      moved_work = p_work, suggested_stage_id = null, suggested_excerpt = null, suggested_at = null, updated_at = now()
  where f.id = card.id
  returning * into card;
  perform private.attention_close('mkt.funnel_suggestion', card.org_id, 'funnel_card', card.id::text);
  perform private.record_event('funnel_card', card.id::text, card.org_id, 'funnel.moved',
    jsonb_strip_nulls(jsonb_build_object('from', card.moved_from, 'to', v_to.id, 'how', p_how,
                                         'excerpt', card.moved_excerpt)));
  -- Another stage, another rule of the Remarketing.
  perform private.followup_card_due(card.id);
  return card;
end
$$;
