-- What writing a hearing on the firm's Google calendar reads (parity TB-055): the firm's calendar and the connection
-- whose grant writes it, and the event: what it is and which case, never anybody's name; when, in the court's zone;
-- where, the place or the link. A cancelled hearing is taken out. Null when the firm has no calendar in force.
create or replace function worker.calendar_sync_target(p_hearing uuid) returns jsonb
language sql stable security definer set search_path = ''
as $$
  select jsonb_build_object(
    'org_id', h.org_id, 'connection', f.connection_id, 'calendar', f.calendar_id,
    'remove', h.status = 'cancelled',
    'kind', h.kind, 'mode', h.mode, 'case_id', h.case_id,
    'case_number', (select c.number from cases.cases c where c.id = h.case_id),
    'court', (select l.court from lawsuits.lawsuits l where l.id = h.lawsuit_id),
    'cnj', (select l.cnj from lawsuits.lawsuits l where l.id = h.lawsuit_id),
    'start', h.starts_at, 'zone', h.zone, 'place', h.place, 'link', h.link, 'status', h.status)
  from lawsuits.hearings h
  join core.firm_calendars f on f.org_id = h.org_id and f.state = 'ok' and f.calendar_id is not null
  join core.connections c on c.id = f.connection_id and c.status = 'connected'
  where h.id = p_hearing
$$;
