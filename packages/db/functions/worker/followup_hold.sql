-- The worker holds a card while it reads and writes its remarketing (mkt.followup_settle, mkt.followup_send), so a
-- message, a loss and a stored state never cross. A card whose conversation is gone has nothing more to follow: its
-- instants and its due mark go. Returns whether there is a card to follow.
create or replace function worker.followup_hold(p_card uuid) returns boolean
language plpgsql volatile security definer set search_path = ''
as $$
declare
  card mkt.funnel_cards;
begin
  select * into card from mkt.funnel_cards f where f.id = p_card for update;
  if not found then
    return false;
  end if;
  if card.conversation_id is null then
    update mkt.funnel_cards
    set followup_due_at = null, followup_next_at = null, followup_lose_at = null,
        followup_state = case when followup_state is not null then 'ended' end, updated_at = now()
    where id = card.id and (followup_due_at is not null or followup_state is distinct from 'ended'
                            and followup_state is not null);
    return false;
  end if;
  return true;
end
$$;
