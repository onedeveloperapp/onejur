-- The firm's models (IA-053): read and written only through their functions.
grant execute on function api.library_models(text), api.library_model(uuid), api.model_save(uuid, text, text, text,
  text, uuid, text, text, text, boolean, uuid), api.model_remove(uuid) to authenticated;
grant select on docs.models to authenticated;
-- The platform's models and the kinds of a piece are reference data: anyone of the platform reads them.
grant select on ref.models, ref.piece_kinds to authenticated, operator, app_server, app_worker;
-- The platform's content is the operator's to write (IA-054).
grant execute on function admin.platform_content(), admin.save_platform_model(uuid, text, text, text, text, text, text,
  text, boolean, boolean), admin.retire_platform_model(uuid), admin.save_platform_source(text, text, text, text, text,
  text, text, text, text, text, text, date, text), admin.retire_platform_source(text, text) to operator;
