-- The hearings whose hour passed with no word of what they gave (parity TB-056), shown two hours after they started,
-- for who went (or the case's people).
create or replace function private.attention_hearing_no_result() returns setof ops.attention_due
language sql stable security definer set search_path = ''
as $$
  select h.org_id, 'hearing', h.id::text, h.case_id, h.attendee_user, h.starts_at + interval '2 hours',
         null::timestamptz, h.starts_at + interval '2 hours', '{}'::jsonb, null::core.firm_function[]
  from lawsuits.hearings h
  where h.status = 'scheduled'
$$;
