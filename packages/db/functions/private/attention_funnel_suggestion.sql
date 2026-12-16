-- The moves OneJur suggests on the Funil where the firm wants a person to decide (parity MK-003, decision
-- move_funnel_card in approval): each waits for whoever reads the attendance until a person answers it or the card
-- moves or ends. The same values private.funnel_suggest opens the line with.
create or replace function private.attention_funnel_suggestion() returns setof ops.attention_due
language sql stable security definer set search_path = ''
as $$
  select f.org_id, 'funnel_card', f.id::text, null::uuid, null::uuid, f.suggested_at, null::timestamptz,
         null::timestamptz, jsonb_build_object('area', f.area_id), null::core.firm_function[]
  from mkt.funnel_cards f
  where f.outcome is null and f.suggested_stage_id is not null
$$;
