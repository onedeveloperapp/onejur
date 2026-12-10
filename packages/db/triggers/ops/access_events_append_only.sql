drop trigger if exists access_events_append_only on ops.access_events;
create trigger access_events_append_only
  before update or delete on ops.access_events
  for each row execute function private.audit_append_only();
