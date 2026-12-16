-- A person marks a card lost (parity MK-004), with one of the platform's reasons or one of the firm's own; a lost card
-- takes another reason; a card whose case opened is never lost. From then on OneJur leaves the card with them. Never
-- in a support visit. Returns what it did.
create or replace function api.funnel_card_lose(p_card uuid, p_reason text, p_reason_id uuid) returns text
language plpgsql volatile security definer set search_path = ''
as $$
declare
  firm uuid := private.funnel_actor();
  card mkt.funnel_cards;
  v_reason text := nullif(btrim(coalesce(p_reason, '')), '');
  v_reason_id uuid;
begin
  select * into card from mkt.funnel_cards f where f.id = p_card and f.org_id = firm for update;
  if not found then
    raise exception 'card_not_found' using errcode = 'P0002';
  end if;
  if card.outcome = 'won' then
    raise exception 'case_opened' using errcode = '22023';
  end if;
  if p_reason_id is not null then
    select r.id, r.name into v_reason_id, v_reason from mkt.funnel_loss_reasons r
    where r.id = p_reason_id and r.org_id = firm and r.removed_at is null;
    if v_reason_id is null then
      raise exception 'reason_invalid' using errcode = '22023';
    end if;
  elsif v_reason is null or not exists (
    select 1 from jsonb_array_elements_text(coalesce((select private.knobs()) #> '{funnel,loss_reasons}', '[]'::jsonb)) d
    where d = v_reason) then
    raise exception 'reason_invalid' using errcode = '22023';
  end if;
  if card.outcome = 'lost' then
    update mkt.funnel_cards set lost_reason = v_reason, lost_reason_id = v_reason_id, held_by_person = true, updated_at = now()
    where id = card.id;
    perform private.record_event('funnel_card', card.id::text, firm, 'funnel.lost', jsonb_build_object('reason', v_reason));
    -- A loss of the Remarketing a person lost again with their reason is theirs: it no longer comes back by itself.
    perform private.followup_card_due(card.id);
  else
    update mkt.funnel_cards set held_by_person = true where id = card.id;
    perform private.funnel_card_ended(card.id, 'lost', null, v_reason, v_reason_id);
  end if;
  perform private.record_audit('mkt.funnel_card_lost', firm, 'funnel_card', card.id::text,
    jsonb_build_object('reason', v_reason));
  return 'lost';
end
$$;
