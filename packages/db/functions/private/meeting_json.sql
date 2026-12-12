-- A meeting as the turn, the conversation and the case read it (parity AT-032).
create or replace function private.meeting_json(p_meeting uuid) returns jsonb
language sql stable security definer set search_path = ''
as $$
  select jsonb_build_object(
    'id', m.id, 'status', m.status, 'blocks', m.blocks, 'subject', m.subject, 'case_id', m.case_id,
    'case_number', (select k.number from cases.cases k where k.id = m.case_id),
    'lawyer_id', m.lawyer_id, 'lawyer', (select nullif(p.display_name, '') from core.profiles p where p.id = m.lawyer_id),
    'offered', m.offered, 'starts_at', m.starts_at, 'ends_at', m.ends_at, 'mode', m.mode, 'video_link', m.video_link,
    'reminder', m.reminder, 'outcome', m.outcome, 'decided_at', m.decided_at,
    'paused', exists (select 1 from cases.case_pauses x where x.meeting_id = m.id and x.ended_at is null))
  from work.client_meetings m where m.id = p_meeting
$$;
