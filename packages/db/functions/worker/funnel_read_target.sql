-- What OneJur reads a card's conversation with (mkt.funnel_read; parity MK-003): the stage the card stands at, the
-- firm's own stages ahead of it (not the one a person took it back from), each with its line, and the conversation's
-- last messages up to the newest, each saying who wrote (the person, OneJur, a person of the firm). Null when there is
-- nothing to read: the card ended or is a person's, no stage of the firm is ahead, or the person wrote nothing after
-- the last reading.
create or replace function worker.funnel_read_target(p_card uuid) returns jsonb
language plpgsql stable security definer set search_path = ''
as $$
declare
  card mkt.funnel_cards;
  c msg.conversations;
  v_most int := least(greatest(coalesce(((select private.knobs()) #>> '{funnel,read_messages}')::int, 30), 5), 60);
  v_until timestamptz;
  v_candidates jsonb;
begin
  select * into card from mkt.funnel_cards f where f.id = p_card;
  if card.id is null or card.outcome is not null or card.held_by_person or card.conversation_id is null then
    return null;
  end if;
  select * into c from msg.conversations x where x.id = card.conversation_id;
  if c.last_inbound_at is null or c.last_inbound_at <= coalesce(card.read_until, card.opened_at - interval '1 hour') then
    return null;
  end if;
  select coalesce(jsonb_agg(jsonb_build_object('id', s.id, 'name', s.name, 'rule', s.rule) order by s.position, s.created_at),
                  '[]'::jsonb)
  into v_candidates
  from mkt.funnel_stages s join mkt.funnel_stages cur on cur.id = card.stage_id
  where s.area_id = card.area_id and s.removed_at is null and s.key is null and s.rule is not null
    and s.position > cur.position and s.id is distinct from card.refused_stage_id;
  if jsonb_array_length(v_candidates) = 0 then
    return null;
  end if;
  -- Up to the newest message, and never short of the person's last one as the vendor dated it.
  select greatest(max(m.created_at), c.last_inbound_at) into v_until from msg.messages m where m.conversation_id = c.id;
  return jsonb_build_object(
    'org_id', card.org_id,
    'card_id', card.id,
    'until', v_until,
    'stage', (select s.name from mkt.funnel_stages s where s.id = card.stage_id),
    'candidates', v_candidates,
    'messages', coalesce((
      select jsonb_agg(jsonb_build_object(
               'who', case m.author when 'client' then 'pessoa' when 'onejur' then 'onejur' else 'escritorio' end,
               'body', m.body, 'kind', m.kind) order by m.created_at, m.id)
      from (select y.* from msg.messages y where y.conversation_id = c.id and y.created_at <= v_until
            order by y.created_at desc, y.id desc limit v_most) m), '[]'::jsonb));
end
$$;
