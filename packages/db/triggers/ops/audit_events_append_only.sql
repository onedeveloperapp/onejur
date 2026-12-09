drop trigger if exists audit_events_append_only on ops.audit_events;
create trigger audit_events_append_only
  before update or delete on ops.audit_events
  for each row execute function private.audit_append_only();
