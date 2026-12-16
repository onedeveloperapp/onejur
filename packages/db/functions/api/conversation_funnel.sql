-- The Funil on the contact's card of the attendance (parity MK-011): one line per area with a card of the
-- conversation, the open one or else the last that ended, with its stage or how it ended, and where its remarketing
-- stands (MK-016: a loss of OneJur's is undone here too). Null when the conversation is not of the person's firm.
create or replace function api.conversation_funnel(p_conversation uuid) returns jsonb
language sql stable security definer set search_path = ''
as $$
  select case when not exists (select 1 from msg.conversations v
                               where v.id = p_conversation and v.org_id = private.funnel_reader()) then null
  else coalesce((
    select jsonb_agg(jsonb_build_object('card_id', x.id, 'area_id', x.area_id, 'area', a.name, 'stage', s.name,
                                        'outcome', x.outcome, 'case_number', k.number,
                                        'followup', case when x.followup_state is not null then jsonb_build_object(
                                          'state', x.followup_state, 'step', x.followup_step,
                                          'total', x.followup_total, 'next_at', x.followup_next_at,
                                          'lose_at', x.followup_lose_at, 'reason', x.followup_reason,
                                          'undoable', x.outcome = 'lost' and x.followup_state = 'lost') end)
                     order by lower(a.name))
    from (select distinct on (f.area_id) f.* from mkt.funnel_cards f
          where f.conversation_id = p_conversation
          order by f.area_id, (f.outcome is null) desc, f.created_at desc) x
    join core.firm_areas a on a.id = x.area_id
    join mkt.funnel_stages s on s.id = x.stage_id
    left join cases.cases k on k.id = x.case_id), '[]'::jsonb) end
$$;
