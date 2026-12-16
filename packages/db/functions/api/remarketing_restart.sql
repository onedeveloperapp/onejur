-- A person starts the remarketing of a card again (parity MK-018): stopped, with its messages over, or with a loss
-- taken back, while the person still has not answered. The stage's messages count again from now. Never in a support
-- visit. Returns what it did.
create or replace function api.remarketing_restart(p_card uuid) returns text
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
  if card.outcome is not null or coalesce(card.followup_state, '') not in ('stopped', 'done', 'kept', 'ending') then
    raise exception 'nothing_to_restart' using errcode = '22023';
  end if;
  perform private.record_event('funnel_card', card.id::text, firm, 'remarketing.restarted', '{}'::jsonb);
  perform private.record_audit('mkt.remarketing_restarted', firm, 'funnel_card', card.id::text, '{}'::jsonb);
  perform private.followup_card_due(card.id);
  return 'restarted';
end
$$;
