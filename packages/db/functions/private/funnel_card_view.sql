-- A card as the board and its panel draw it (parity MK-001, MK-004): who it is by the person's record, the name the
-- firm saved or the WhatsApp's (never a copy on the card, MK-A12), what it is about, where it stands, its value and its
-- origin; the conversation now (with OneJur, or with whom of the firm), the suggestion that waits, the last move with
-- who made it and whether it is undone in one click, whether OneJur attended it alone, and where its remarketing stands
-- as the rule last said (MK-018), with what a person may do of it. Never a fee share.
create or replace function private.funnel_card_view(f mkt.funnel_cards) returns jsonb
language sql stable security definer set search_path = ''
as $$
  select jsonb_build_object(
    'id', f.id, 'stage_id', f.stage_id, 'outcome', f.outcome,
    'name', coalesce(nullif(btrim(p.full_name), ''), nullif(btrim(k.saved_name), ''), nullif(btrim(c.profile_name), '')),
    'wa_end', right(c.wa_id, 4),
    'case_type', f.case_type, 'origin', f.origin, 'origin_detail', f.origin_detail,
    'value_cents', f.value_cents, 'value_by', f.value_by, 'lost_reason', f.lost_reason,
    'opened_at', f.opened_at, 'stage_at', f.stage_at, 'closed_at', f.closed_at,
    'conversation_id', f.conversation_id, 'case_id', f.case_id,
    'case_number', (select kk.number from cases.cases kk where kk.id = f.case_id),
    'with_one', c.holder = 'onejur', 'with', h.display_name,
    'last_at', c.last_message_at, 'last_direction', c.last_direction,
    'alone', f.person_wrote_at is null,
    'held_by_person', f.held_by_person,
    'suggested', case when f.suggested_stage_id is not null then jsonb_build_object(
      'stage_id', f.suggested_stage_id, 'excerpt', f.suggested_excerpt, 'at', f.suggested_at) end,
    'moved', case when f.moved_at is not null then jsonb_build_object(
      'how', f.moved_how, 'by', m.display_name, 'by_one', f.moved_by is null, 'from', f.moved_from,
      'excerpt', f.moved_excerpt, 'at', f.moved_at,
      'undoable', f.moved_how = 'reading' and f.outcome is null and f.moved_from is not null
        and exists (select 1 from mkt.funnel_stages s where s.id = f.moved_from and s.removed_at is null)) end,
    'followup', case when f.followup_state is not null then jsonb_build_object(
      'state', f.followup_state, 'step', f.followup_step, 'total', f.followup_total,
      'next_at', f.followup_next_at, 'lose_at', f.followup_lose_at, 'reason', f.followup_reason,
      'stoppable', f.outcome is null and f.followup_state in ('waiting', 'ending'),
      'restartable', f.outcome is null and f.followup_state in ('stopped', 'done', 'kept', 'ending'),
      'undoable', f.outcome = 'lost' and f.followup_state = 'lost') end)
  from (select 1) one
  left join core.people p on p.id = f.person_id
  left join msg.conversations c on c.id = f.conversation_id
  left join msg.contacts k on k.number_id = c.number_id and k.wa_id = c.wa_id
  left join core.profiles h on h.id = c.held_by and c.holder = 'person'
  left join core.profiles m on m.id = f.moved_by
$$;
