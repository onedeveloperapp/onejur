-- The firm's Google calendar that stopped (parity TB-055): its grant taken back or the calendar deleted at Google; who
-- manages the firm connects it again.
create or replace function private.attention_calendar_lost() returns setof ops.attention_due
language sql stable security definer set search_path = ''
as $$
  select f.org_id, 'firm', f.org_id::text, null::uuid, null::uuid, null::timestamptz, null::timestamptz,
         null::timestamptz, jsonb_build_object('reason', f.lost_reason), null::core.firm_function[]
  from core.firm_calendars f
  where f.state = 'lost'
$$;
