-- What the rule funil-v1 said of a conversation's card (mkt.funnel_follow; parity MK-001, MK-003, MK-006), applied in
-- one transaction: a card opened where the record places it, with its origin and the kind of case the triage read;
-- moved forward, or only the record's stage remembered; ended when the case opened, or when the subject ended while no
-- person had the card. OneJur's moves go to what OneJur did (mkt.card_moved). Whether a person of the team wrote while
-- a card is open is kept. When the open card has the firm's own stages ahead and the person wrote after OneJur last
-- read, OneJur reads the conversation with them (mkt.funnel_read). The instant the conversation was due is cleared,
-- unless something changed since. Returns what it did.
create or replace function worker.funnel_apply(p_conversation uuid, p_verdict jsonb, p_version text, p_due timestamptz)
returns jsonb
language plpgsql volatile security definer set search_path = ''
as $$
declare
  c msg.conversations;
  w msg.conversation_flow;
  card mkt.funnel_cards;
  v_stage mkt.funnel_stages;
  v_act text := p_verdict ->> 'act';
  v_end text := p_verdict #>> '{end,outcome}';
  v_case uuid;
  v_type text;
  v_work bigint;
  v_done text := coalesce(p_verdict ->> 'act', 'none');
  v_read boolean := false;
begin
  if p_version is null or p_version !~ '^[a-z]+-v[0-9]+$' or v_act is null or v_act not in ('none', 'open', 'follow') then
    raise exception 'funnel_verdict_invalid' using errcode = '22023';
  end if;
  select * into c from msg.conversations x where x.id = p_conversation;
  select * into w from msg.conversation_flow x where x.conversation_id = p_conversation for update;
  if c.id is null or w.conversation_id is null then
    return jsonb_build_object('done', 'gone');
  end if;
  -- The kind of case of the area's script the triage read, by its name.
  select t ->> 'nome' into v_type
  from core.area_scripts s
  cross join lateral jsonb_array_elements(case when jsonb_typeof(s.script -> 'tipos') = 'array'
                                               then s.script -> 'tipos' else '[]'::jsonb end) t
  where w.area_intake ->> 'area_id' = w.subject_area_id::text and s.id::text = w.area_intake ->> 'script_id'
    and t ->> 'chave' = w.area_intake ->> 'type'
  limit 1;

  if v_act = 'open' and w.subject_area_id is not null then
    select * into v_stage from mkt.funnel_stages s
    where s.id = (p_verdict ->> 'stageId')::uuid and s.area_id = w.subject_area_id and s.removed_at is null;
    if v_stage.id is null or coalesce(p_verdict ->> 'origin', '') = '' then
      v_done := 'stale';
    else
      insert into mkt.funnel_cards (org_id, area_id, conversation_id, person_id, case_type, opened_at, stage_id,
                                    furthest_stage_id, rule_stage_id, rule_version, origin, origin_detail, qualified_at)
      values (c.org_id, w.subject_area_id, c.id, c.person_id, left(btrim(v_type), 80), w.subject_at, v_stage.id,
              v_stage.id, v_stage.id, p_version, p_verdict ->> 'origin',
              nullif(left(btrim(coalesce(p_verdict ->> 'originDetail', '')), 120), ''),
              case when private.funnel_stage_qualifies(v_stage.id) then now() end)
      on conflict (area_id, conversation_id) where outcome is null and conversation_id is not null do nothing
      returning * into card;
      if card.id is null then
        v_done := 'stale';
      else
        perform private.record_event('funnel_card', card.id::text, c.org_id, 'funnel.opened',
          jsonb_build_object('stage', v_stage.id, 'origin', card.origin));
        -- The Remarketing reads the new card (MK-015).
        perform private.followup_card_due(card.id);
      end if;
    end if;
  elsif v_act = 'follow' then
    select * into card from mkt.funnel_cards f
    where f.id = (p_verdict ->> 'cardId')::uuid and f.conversation_id = c.id
    for update;
    if card.id is null or card.outcome is not null then
      v_done := 'stale';
      card := null;
    else
      if card.case_type is null and v_type is not null and card.area_id = w.subject_area_id then
        update mkt.funnel_cards set case_type = left(btrim(v_type), 80), updated_at = now()
        where id = card.id returning * into card;
      end if;
      if nullif(p_verdict ->> 'stageId', '') is not null and not card.held_by_person then
        select s.* into v_stage from mkt.funnel_stages s
        join mkt.funnel_stages cur on cur.id = card.stage_id
        where s.id = (p_verdict ->> 'stageId')::uuid and s.area_id = card.area_id and s.removed_at is null
          and s.position > cur.position;
        if v_stage.id is not null then
          v_work := private.record_work('mkt.card_moved', c.org_id, null, 'funnel_card', card.id::text);
          card := private.funnel_card_moved(card.id, v_stage.id, 'record', null, v_work);
        end if;
      end if;
      if nullif(p_verdict ->> 'ruleStageId', '') is not null then
        update mkt.funnel_cards f set rule_stage_id = s.id, rule_version = p_version, updated_at = now()
        from mkt.funnel_stages s
        where f.id = card.id and s.id = (p_verdict ->> 'ruleStageId')::uuid and s.area_id = card.area_id
        returning f.* into card;
      end if;
    end if;
  end if;

  -- The end the record says: the case opened ends any card; the subject that ended, only a card no person has.
  if card.id is not null and card.outcome is null and v_end = 'won' then
    select k.id into v_case from cases.cases k
    where k.id = (p_verdict #>> '{end,caseId}')::uuid and k.org_id = c.org_id;
    if v_case is not null then
      card := private.funnel_card_ended(card.id, 'won', v_case, null, null);
    end if;
  elsif card.id is not null and card.outcome is null and v_end = 'lost' and not card.held_by_person then
    card := private.funnel_card_ended(card.id, 'lost', null, p_verdict #>> '{end,reason}', null);
  end if;

  -- Whether a person of the team wrote while each open card of the conversation is open ("O OneJur atendeu sozinho").
  update mkt.funnel_cards f
  set person_wrote_at = (select min(m.created_at) from msg.messages m
                         where m.conversation_id = f.conversation_id and m.direction = 'out'
                           and m.author in ('person', 'phone') and m.created_at >= f.opened_at),
      updated_at = now()
  where f.conversation_id = c.id and f.outcome is null and f.person_wrote_at is null
    and exists (select 1 from msg.messages m
                where m.conversation_id = f.conversation_id and m.direction = 'out'
                  and m.author in ('person', 'phone') and m.created_at >= f.opened_at);

  update msg.conversation_flow set funnel_due_at = null
  where conversation_id = c.id and funnel_due_at is not distinct from p_due;

  -- The firm's own stages ahead of the open card, read in the conversation when the person wrote after the last reading.
  select * into card from mkt.funnel_cards f
  where f.area_id = w.subject_area_id and f.conversation_id = c.id and f.outcome is null;
  if card.id is not null and not card.held_by_person
     and c.last_inbound_at > coalesce(card.read_until, card.opened_at - interval '1 hour')
     and exists (select 1 from mkt.funnel_stages s join mkt.funnel_stages cur on cur.id = card.stage_id
                 where s.area_id = card.area_id and s.removed_at is null and s.key is null and s.rule is not null
                   and s.position > cur.position and s.id is distinct from card.refused_stage_id) then
    perform private.enqueue('mkt.funnel_read', card.id::text, c.org_id, '{}'::jsonb, now() + interval '20 seconds');
    v_read := true;
  end if;
  return jsonb_build_object('done', v_done, 'card', card.id, 'read', v_read);
end
$$;
