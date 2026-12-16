-- Where a card's remarketing stands, as the rule remarketing-v1 said it (mkt.followup_send, mkt.followup_settle; parity
-- MK-018, rule 11): written on the card only when it changed, so the board's mark moves only then; the instant the
-- card was due is cleared unless something changed since (p_due, what the worker read); and the worker wakes at the
-- instant it changes by itself: the next message (mkt.followup_send) or the loss (mkt.followup_settle). A state whose
-- instant passed wakes it at once. Returns the state stored, or gone.
create or replace function worker.followup_store(p_card uuid, p_state jsonb, p_version text, p_due timestamptz)
returns text
language plpgsql volatile security definer set search_path = ''
as $$
declare
  card mkt.funnel_cards;
  v_state text := p_state ->> 'state';
  v_next timestamptz := case when p_state ->> 'state' = 'waiting' then (p_state ->> 'nextAt')::timestamptz end;
  v_lose timestamptz := case when p_state ->> 'state' = 'ending' then (p_state ->> 'loseAt')::timestamptz end;
  v_reason text := nullif(left(btrim(coalesce(p_state ->> 'reason', '')), 120), '');
begin
  if p_version is null or p_version !~ '^remarketing-v[0-9]+$' or v_state is null
     or (v_state = 'waiting' and v_next is null) or (v_state = 'ending' and v_lose is null) then
    raise exception 'followup_state_invalid' using errcode = '22023';
  end if;
  update mkt.funnel_cards f
  set followup_state = v_state,
      followup_step = least(greatest(coalesce((p_state ->> 'step')::int, 0), 0), 3),
      followup_total = least(greatest(coalesce((p_state ->> 'total')::int, 0), 0), 3),
      followup_next_at = v_next,
      followup_lose_at = v_lose,
      followup_by_template = coalesce((p_state ->> 'byTemplate')::boolean, false),
      followup_reason = case when char_length(v_reason) >= 2 then v_reason end,
      followup_version = p_version,
      updated_at = now()
  where f.id = p_card
    and (f.followup_state, f.followup_step, f.followup_total, f.followup_next_at, f.followup_lose_at,
         f.followup_by_template, f.followup_reason, f.followup_version)
        is distinct from
        (v_state, least(greatest(coalesce((p_state ->> 'step')::int, 0), 0), 3)::smallint,
         least(greatest(coalesce((p_state ->> 'total')::int, 0), 0), 3)::smallint, v_next, v_lose,
         coalesce((p_state ->> 'byTemplate')::boolean, false),
         case when char_length(v_reason) >= 2 then v_reason end, p_version);
  -- Due no more, unless something changed since the worker read it; a look that changed nothing moves no mark.
  update mkt.funnel_cards f set followup_due_at = null
  where f.id = p_card and f.followup_due_at is not null and f.followup_due_at is not distinct from p_due;
  select * into card from mkt.funnel_cards f where f.id = p_card;
  if card.id is null then
    return 'gone';
  end if;
  if v_next is not null then
    perform private.enqueue('mkt.followup_send', card.id::text, card.org_id, '{}'::jsonb, greatest(v_next, now()));
  elsif v_lose is not null then
    perform private.enqueue('mkt.followup_settle', card.id::text, card.org_id, '{}'::jsonb, greatest(v_lose, now()));
  end if;
  return v_state;
end
$$;
