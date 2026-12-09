-- The families: read under their policies (the firm's rows; the bell, the person's own); written only through their
-- private functions, which commands of every role call.
grant select on ops.outbound_notices, ops.entity_events, ops.import_batches, ops.import_rows to authenticated;
grant select on docs.files to authenticated;
grant select on msg.notifications, msg.bell_state to authenticated;
grant usage on schema msg to authenticated;
grant execute on function
  private.notice_reserve(text, uuid, text, text, text, text, text, jsonb),
  private.record_event(text, text, uuid, text, jsonb),
  private.access_link_create(text, uuid, text, text, timestamptz),
  private.access_link_revoke(uuid),
  private.notify(uuid, uuid, text, text, text, jsonb, text)
to authenticated, operator, app_server, app_worker;
grant execute on function private.access_link_resolve(text) to anon, authenticated, app_server, app_worker;
grant execute on function private.alert_count(text, text, text) to app_server, app_worker;
grant execute on function api.my_bell(int), api.bell_seen() to authenticated;
grant execute on function worker.notice_sending(bigint, boolean), worker.notice_done(bigint, text, text), worker.notices_unconfirm(interval) to app_worker;
