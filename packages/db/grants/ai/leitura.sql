-- The reading of a document to start a registration (parity IA-064): a person asks it through api and reads the row of
-- their firm under the policies; the job reads its target, finishes it and is enqueued again by its net.
grant select on ai.document_reads to authenticated;
grant execute on function api.read_document(uuid, text) to authenticated;
-- Since when the AI behind a task is down (IA-008), for the person who waits on a reading.
grant execute on function api.ai_down_since(text) to authenticated;
grant execute on function
  worker.document_read_target(uuid),
  worker.document_read_done(uuid, uuid, boolean, text, jsonb),
  worker.reconcile_document_read()
to app_worker;
