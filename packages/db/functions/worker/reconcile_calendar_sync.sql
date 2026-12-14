-- lawsuits.calendar_sync is due for every hearing of a firm with a calendar in force whose event was never written or
-- is older than the hearing's last change, with no job (E: the hourly net).
create or replace function worker.reconcile_calendar_sync() returns int
language sql volatile security definer set search_path = ''
as $$
  select count(private.enqueue('lawsuits.calendar_sync', h.id::text, h.org_id))::int
  from lawsuits.hearings h
  join core.firm_calendars f on f.org_id = h.org_id and f.state = 'ok'
  where h.starts_at > now() - interval '60 days' and h.calendar_failure is distinct from 'calendar_lost'
    and (h.calendar_synced_at is null or h.calendar_synced_at < h.updated_at)
    and not exists (select 1 from ops.jobs j where j.kind = 'lawsuits.calendar_sync' and j.key = h.id::text)
$$;
