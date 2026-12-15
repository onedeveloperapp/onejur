-- The public site (parity SP-002, SP-011 to SP-014): the server reads what every page shows and keeps what a visitor
-- sends; the worker reads a contact to tell the operator; the operator writes the site's settings and answers the
-- contacts. No role reads the tables of pub directly.
grant usage on schema pub to app_server, app_worker, operator;
grant execute on function api.site_frame(), api.site_contact(text, text, text, text) to app_server;
grant execute on function worker.contact_notice_read(uuid) to app_worker;
grant execute on function admin.site_leads(int), admin.site_lead_answered(uuid, boolean),
  admin.site_lead_delete(uuid, text), admin.site_settings(), admin.site_settings_save(text, text, text, text)
to operator;
