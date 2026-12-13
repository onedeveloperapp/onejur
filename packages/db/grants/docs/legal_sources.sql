-- The firm's library of verified sources (IA-051): read and written only through its functions.
grant execute on function api.library_sources(text), api.legal_source_save(uuid, text, text, text, text, text, text, text,
  text, text, text, text, date), api.legal_source_retire(uuid, text) to authenticated;
grant select on docs.legal_sources to authenticated;
-- The platform's sources are reference data: anyone of the platform reads them.
grant select on ref.legal_sources to authenticated, operator, app_server, app_worker;
