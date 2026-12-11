drop trigger if exists usage_events_append_only on analytics.usage_events;
create trigger usage_events_append_only
  before update or delete on analytics.usage_events
  for each row execute function private.audit_append_only();
