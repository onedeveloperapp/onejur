-- The requests for a model (IA-055): read and written only through their functions.
grant execute on function api.model_imports(text), api.model_import_request(uuid, text, text),
  api.model_import_answer(uuid, text[]), api.model_import_save(uuid, text, boolean), api.model_import_dismiss(uuid)
  to authenticated;
grant select on docs.model_imports to authenticated;
-- The job reads its target, writes what it read and what the marking answered, forgets the request at its instant,
-- and is enqueued again by its nets.
grant execute on function
  worker.model_import_target(uuid),
  worker.model_import_read(uuid, jsonb, text),
  worker.model_import_marked(uuid, jsonb),
  worker.model_import_expire(uuid),
  worker.reconcile_model_import(),
  worker.reconcile_model_import_expire()
to app_worker;
