-- A person stops the remarketing of a card (parity MK-017, MK-018) for this silence: no more message goes and the card
-- is not lost by it; the person's next message starts a new silence, and "Recomeçar" starts it again before that.
-- The card says it at once; the worker reads it again in a moment by the rule. Never in a support visit. Returns what
-- it did.
create or replace function api.remarketing_stop(p_card uuid) returns text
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
  if card.outcome is not null or card.followup_state is distinct from 'waiting'
     and card.followup_state is distinct from 'ending' then
    raise exception 'nothing_to_stop' using errcode = '22023';
  end if;
  perform private.record_event('funnel_card', card.id::text, firm, 'remarketing.stopped', '{}'::jsonb);
  perform private.record_audit('mkt.remarketing_stopped', firm, 'funnel_card', card.id::text,
    jsonb_build_object('step', card.followup_step, 'total', card.followup_total));
  update mkt.funnel_cards set followup_state = 'stopped', followup_next_at = null, followup_lose_at = null,
    updated_at = now()
  where id = card.id;
  perform private.followup_card_due(card.id);
  return 'stopped';
end
$$;
