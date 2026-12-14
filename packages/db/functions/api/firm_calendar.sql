-- The firm's Google calendar as its card shows it (parity TB-055): whether it is connected or stopped and why, and
-- whether the reader may connect it. Null for someone of no firm.
create or replace function api.firm_calendar() returns jsonb
language sql stable security definer set search_path = ''
as $$
  select case when private.firm() is null then null else jsonb_build_object(
    'state', (select f.state from core.firm_calendars f where f.org_id = private.firm()),
    'connected_at', (select f.connected_at from core.firm_calendars f where f.org_id = private.firm()),
    'lost_reason', (select f.lost_reason from core.firm_calendars f where f.org_id = private.firm()),
    'can_manage', coalesce(private.firm_role() in ('owner', 'admin'), false)
                  and current_setting('app.visit', true) is distinct from 'on') end
$$;
