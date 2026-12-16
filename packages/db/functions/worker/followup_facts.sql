-- What the rule remarketing-v1 reads of a card (mkt.followup_send, mkt.followup_settle; parity MK-014 to MK-016): its
-- stage with the rule the firm saved there, the platform's proposal, whether the stage is OneJur's in an area with a
-- script (only those follow the proposal), whether the card is the one of its conversation's subject (only that one is
-- followed, so a conversation never gets two remarketings at once), the conversation now, the marks of its silences
-- (each message sent, by its row of ops.outbound_notices; the loss for a silence and the acts of a person, by the card's
-- timeline), the last act of a person on the card, what holds OneJur back (SAIR, a meeting it waits on, the firm's
-- approval of OneJur's replies, a number that is off), when the 24 hours of WhatsApp close, and the notices' hours.
-- Past the 24 hours nothing goes (D55), so no template is usable. Null when the card has no conversation.
create or replace function worker.followup_facts(p_card uuid) returns jsonb
language sql stable security definer set search_path = ''
as $$
  select jsonb_build_object(
    'org_id', f.org_id,
    'card_id', f.id,
    'conversation_id', c.id,
    'due', f.followup_due_at,
    'state', f.followup_state,
    'now', now(),
    'stage', jsonb_build_object(
      'key', s.key,
      'proposed', s.key is not null
        and exists (select 1 from core.area_scripts x where x.area_id = f.area_id and x.status = 'published'),
      'saved', case when s.followup_enabled is not null then jsonb_build_object(
        'enabled', s.followup_enabled, 'steps', to_jsonb(s.followup_steps), 'loseAfter', s.followup_lose_after,
        'loseReason', s.followup_lose_reason) end),
    'proposal', (select private.knobs()) -> 'remarketing',
    'card', jsonb_build_object('outcome', f.outcome, 'openedAt', f.opened_at, 'closedAt', f.closed_at,
                               'current', f.area_id is not distinct from w.subject_area_id),
    'otherOpen', exists (select 1 from mkt.funnel_cards o
                         where o.area_id = f.area_id and o.conversation_id = f.conversation_id and o.outcome is null
                           and o.id <> f.id),
    'conversation', jsonb_build_object(
      'withOneJur', c.state = 'open' and c.holder = 'onejur',
      'lastInboundAt', c.last_inbound_at,
      'lastMessageAt', c.last_message_at,
      'lastFromFirm', c.last_direction = 'out'),
    'marks', coalesce((select jsonb_agg(jsonb_build_object('kind', m.kind, 'at', m.at, 'reason', m.reason)
                                        order by m.at)
                       from (select 'sent' as kind, n.reserved_at as at, null::text as reason
                             from ops.outbound_notices n
                             where n.kind = 'mkt.remarketing' and n.subject_type = 'funnel_card'
                               and n.subject_id = f.id::text and n.state <> 'skipped'
                             union all
                             select case when e.kind = 'funnel.lost' then 'lost' else substr(e.kind, 13) end, e.at,
                                    e.detail ->> 'reason'
                             from ops.entity_events e
                             where e.entity_type = 'funnel_card' and e.entity_id = f.id::text and e.org_id = f.org_id
                               and (e.kind in ('remarketing.undone', 'remarketing.stopped', 'remarketing.restarted')
                                    or (e.kind = 'funnel.lost' and e.detail ->> 'by' = 'remarketing'))
                             order by 2 desc
                             limit 100) m), '[]'::jsonb),
    'personActedAt', (select max(e.at) from ops.entity_events e
                      where e.entity_type = 'funnel_card' and e.entity_id = f.id::text and e.org_id = f.org_id
                        and e.actor_type = 'person' and e.kind like 'funnel.%'),
    'holds', jsonb_build_object(
      'optedOut', exists (select 1 from msg.stops x where x.org_id = c.org_id and x.wa_id = c.wa_id),
      'meeting', exists (select 1 from work.client_meetings m
                         where m.conversation_id = c.id
                           and (m.status in ('offered', 'to_person') or (m.status = 'scheduled' and m.blocks))),
      'approval', (private.autonomy_mode(c.org_id, 'reply_client')).mode = 'approval',
      'numberActive', exists (select 1 from msg.numbers n where n.id = c.number_id and n.state = 'active')),
    'window', jsonb_build_object('closesAt', c.last_inbound_at + interval '24 hours', 'templateUsable', false),
    'hours', jsonb_build_object(
      'from', coalesce(((select private.knobs()) -> 'notices' ->> 'from_hour')::int, 8),
      'until', coalesce(((select private.knobs()) -> 'notices' ->> 'until_hour')::int, 20)))
  from mkt.funnel_cards f
  join mkt.funnel_stages s on s.id = f.stage_id
  join msg.conversations c on c.id = f.conversation_id
  left join msg.conversation_flow w on w.conversation_id = c.id
  where f.id = p_card
$$;
