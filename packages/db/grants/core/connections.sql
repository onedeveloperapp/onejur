-- The firm's accounts at its vendors and the vault (parity ID-045, ID-058). Nobody reads or writes core.connections or
-- custody.secrets directly: a person starts, ends and reads through api, who manages the firm (a custody also by its
-- lawyer and the sócios, each function asks); the server seals, reads, reports and the worker also expires and
-- rewraps through worker, each read recorded with its purpose. No role has usage on the schema custody.
grant execute on function api.begin_connection(text, text, text), api.disconnect_connection(uuid),
  api.firm_connections_view() to authenticated;
grant execute on function
  worker.vault_store(uuid, uuid, integer, text, text, text, timestamptz, jsonb),
  worker.vault_read(uuid, uuid, text),
  worker.vault_report(uuid, uuid, boolean, text)
to app_server, app_worker;
grant execute on function
  worker.vault_rewrap_pending(integer, integer),
  worker.vault_rewrap_read(uuid, uuid),
  worker.vault_rewrap(uuid, uuid, integer, integer, text, text, text),
  worker.vault_discard(uuid, uuid, text),
  worker.vault_key_seen(integer),
  worker.connection_expire(uuid)
to app_worker;
