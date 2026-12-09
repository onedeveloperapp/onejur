-- Commands of every role call it; the event's kind of actor comes from the session.
grant execute on function private.record_audit(text, uuid, text, text, jsonb) to authenticated, operator, app_server, app_worker;
