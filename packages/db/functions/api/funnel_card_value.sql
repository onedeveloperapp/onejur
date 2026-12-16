-- A person gives the value proposed of a card, the firm's expected fees, or takes it out (parity MK-005). The value of
-- a module's card is OneJur's (F13). Never in a support visit. Returns what it did.
create or replace function api.funnel_card_value(p_card uuid, p_cents bigint) returns text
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
  if p_cents is not null and (p_cents < 0 or p_cents > 100000000000) then
    raise exception 'value_invalid' using errcode = '22023';
  end if;
  if card.value_cents is not distinct from p_cents and (p_cents is null or card.value_by = 'person') then
    return 'unchanged';
  end if;
  update mkt.funnel_cards
  set value_cents = p_cents, value_by = case when p_cents is not null then 'person' end,
      value_of = case when p_cents is not null then 'fees' end, updated_at = now()
  where id = card.id;
  perform private.record_event('funnel_card', card.id::text, firm, 'funnel.value', jsonb_build_object('cents', p_cents));
  perform private.record_audit('mkt.funnel_value_set', firm, 'funnel_card', card.id::text,
    jsonb_build_object('cents', p_cents));
  return 'saved';
end
$$;
