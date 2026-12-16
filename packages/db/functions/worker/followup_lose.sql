-- A card OneJur loses for a silence (mkt.followup_settle; parity MK-016), as the rule remarketing-v1 said, with the card
-- locked by the caller: lost with the stage's reason (one of the firm's own by its name, else the platform's), its
-- timeline saying the loss was the Remarketing's after how many messages, which a person undoes in a click and the
-- person's next message takes back. Returns what came of it.
create or replace function worker.followup_lose(p_card uuid, p_reason text, p_steps int) returns text
language plpgsql volatile security definer set search_path = ''
as $$
declare
  card mkt.funnel_cards;
  v_reason text := left(btrim(coalesce(p_reason, '')), 120);
  v_own mkt.funnel_loss_reasons;
begin
  select * into card from mkt.funnel_cards f where f.id = p_card for update;
  if not found or card.outcome is not null then
    return 'ended';
  end if;
  if char_length(v_reason) < 2 then
    v_reason := 'Sem resposta';
  end if;
  select * into v_own from mkt.funnel_loss_reasons r
  where r.org_id = card.org_id and lower(r.name) = lower(v_reason) and r.removed_at is null;
  perform private.funnel_card_ended(card.id, 'lost', null, coalesce(v_own.name, v_reason), v_own.id,
    jsonb_build_object('by', 'remarketing', 'steps', greatest(coalesce(p_steps, 0), 0)));
  return 'lost';
end
$$;
