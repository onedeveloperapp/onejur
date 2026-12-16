-- A person takes back the move OneJur read in the conversation (parity MK-004), when it is the card's last: the card
-- goes back where it was, the furthest stage it had before is given back (the month's funnel never counts the move),
-- the act leaves what OneJur did, OneJur does not read the card into that stage again, and from then on leaves the card
-- with the person. Never in a support visit. Returns what it did.
create or replace function api.funnel_card_undo(p_card uuid) returns text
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
  if card.outcome is not null or card.moved_how is distinct from 'reading' or card.moved_from is null
     or not exists (select 1 from mkt.funnel_stages s where s.id = card.moved_from and s.removed_at is null) then
    raise exception 'nothing_to_undo' using errcode = '22023';
  end if;
  perform private.funnel_card_moved(card.id, card.moved_from, 'undo');
  update mkt.funnel_cards
  set refused_stage_id = card.stage_id, held_by_person = true,
      furthest_stage_id = coalesce(card.furthest_before, furthest_stage_id), furthest_before = null, updated_at = now()
  where id = card.id;
  if card.moved_work is not null then
    perform private.undo_work(card.moved_work);
  end if;
  perform private.record_audit('mkt.funnel_move_undone', firm, 'funnel_card', card.id::text,
    jsonb_build_object('from', card.stage_id, 'to', card.moved_from));
  return 'undone';
end
$$;
