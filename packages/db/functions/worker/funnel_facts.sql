-- What the funnel reads of a conversation (mkt.funnel_follow; parity MK-003, MK-006, MK-009), for the rule funil-v1:
-- the area of its subject with the area's stages and whether it has a published script; when the subject began and how
-- its triage ended; the triage of that area under way, its step and whether it asked something; whether a person of
-- the firm or its phone holds the conversation; the case of the area opened for the conversation's person since the
-- subject began; where the person came from (a case of the firm before the subject, an ad of the last seven days, what
-- they wrote around the subject's start, for the site's greeting, who they said referred the firm); and the card of the conversation in that area, the
-- open one, else the last that ended. With the instant the conversation was due, which the apply clears; the facts are
-- null when the conversation has no subject of a live area to follow. Null when the conversation is gone.
create or replace function worker.funnel_facts(p_conversation uuid) returns jsonb
language plpgsql stable security definer set search_path = ''
as $$
declare
  c msg.conversations;
  w msg.conversation_flow;
  a core.firm_areas;
  card mkt.funnel_cards;
begin
  select * into c from msg.conversations x where x.id = p_conversation;
  select * into w from msg.conversation_flow x where x.conversation_id = p_conversation;
  if c.id is null or w.conversation_id is null then
    return null;
  end if;
  select * into a from core.firm_areas x where x.id = w.subject_area_id and x.org_id = c.org_id and x.removed_at is null;
  if a.id is null then
    return jsonb_build_object('org_id', c.org_id, 'due', w.funnel_due_at, 'facts', null);
  end if;
  select * into card from mkt.funnel_cards f
  where f.area_id = a.id and f.conversation_id = c.id
  order by (f.outcome is null) desc, f.created_at desc
  limit 1;
  return jsonb_build_object(
    'org_id', c.org_id,
    'due', w.funnel_due_at,
    'facts', jsonb_build_object(
      'area', jsonb_build_object('id', a.id,
        'kind', case when exists (select 1 from core.area_scripts s where s.area_id = a.id and s.status = 'published')
                     then 'script' else 'firm' end),
      'stages', coalesce((select jsonb_agg(jsonb_build_object('id', s.id, 'key', s.key, 'position', s.position)
                                           order by s.position, s.created_at)
                          from mkt.funnel_stages s where s.area_id = a.id and s.removed_at is null), '[]'::jsonb),
      'subject', jsonb_build_object('at', w.subject_at, 'end', w.subject_end),
      'intake', case when w.area_intake ->> 'area_id' = a.id::text then jsonb_build_object(
          'step', coalesce(w.area_intake ->> 'etapa', 'perguntas'),
          'asked', nullif(w.area_intake ->> 'type', '') is not null or nullif(w.area_intake ->> 'asked', '') is not null)
        end,
      'held', c.holder in ('person', 'phone'),
      'case_opened', (select k.id from cases.cases k
                      where k.org_id = c.org_id and k.area_id = a.id and c.person_id is not null
                        and k.opened_at >= w.subject_at - interval '1 minute'
                        and exists (select 1 from cases.parties x where x.case_id = k.id and x.person_id = c.person_id)
                      order by k.opened_at desc limit 1),
      'origin', jsonb_build_object(
        'had_case_before', c.person_id is not null and exists (
          select 1 from cases.parties x join cases.cases k on k.id = x.case_id
          where x.person_id = c.person_id and k.org_id = c.org_id and k.opened_at < w.subject_at - interval '1 minute'),
        'agency', false,
        'ad', c.ad_referral is not null and c.ad_at >= w.subject_at - interval '7 days',
        'opening', coalesce((select jsonb_agg(left(m.body, 300) order by m.created_at)
                             from (select y.body, y.created_at from msg.messages y
                                   where y.conversation_id = c.id and y.direction = 'in' and y.body is not null
                                     and y.created_at between w.subject_at - interval '1 hour'
                                                          and w.subject_at + interval '10 minutes'
                                   order by y.created_at limit 5) m), '[]'::jsonb),
        -- Who the person said referred the firm (MK-033), said within the seven days before the subject or since.
        'referred_by', case when w.referred_at >= w.subject_at - interval '7 days' then w.referred_by end),
      'card', case when card.id is not null then jsonb_build_object(
          'id', card.id, 'stage_id', card.stage_id, 'rule_stage_id', card.rule_stage_id, 'outcome', card.outcome,
          'closed_at', card.closed_at, 'held_by_person', card.held_by_person) end));
end
$$;
