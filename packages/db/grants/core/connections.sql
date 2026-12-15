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
-- The two custodies of a lawyer (parity ID-059, ID-060): the lawyer starts one for themself, the lawyer, a sócio or
-- who manages the firm ends it; the server seals it and keeps a batch's code; only the worker opens one, for a use it
-- declares, and takes a batch's code; both may end one by the system's word. core.custody_uses is read through
-- api.firm_connections_view alone.
grant execute on function api.begin_custody(text, text, text), api.end_custody(uuid) to authenticated;
grant execute on function
  worker.custody_store(uuid, uuid, uuid, text, integer, text, text, text, text, timestamptz),
  worker.batch_code_store(uuid, uuid, uuid, uuid, integer, text, text, text, text),
  worker.custody_end(uuid, uuid, text)
to app_server, app_worker;
grant execute on function
  worker.custody_open(uuid, uuid, text, uuid, uuid, text[]),
  worker.custody_finish(uuid, uuid, uuid, boolean, integer, text),
  worker.batch_code_take(uuid, uuid, uuid),
  worker.batch_code_expire(uuid)
to app_worker;
-- The firm's MNI credential (the owner, 2026-12-15, D53): who manages the firm starts it and reads the courts whose
-- channel is open; the server seals it with the browser's public key; only the browser (app_worker) opens it, for a
-- running batch of the court's channel.
grant execute on function api.mni_credential_begin(text), api.mni_channels() to authenticated;
grant execute on function
  worker.mni_credential_store(uuid, uuid, uuid, integer, text, text, text, text, timestamptz, jsonb)
to app_server;
grant execute on function worker.mni_credential_open(uuid, uuid, uuid) to app_worker;
