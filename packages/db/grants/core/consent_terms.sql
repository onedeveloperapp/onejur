-- The legal texts (parity ID-067, OP-024): public words, read by a person signed in or, before that, by the server's own
-- role (nothing is granted to anon); accepted by the person; published by the operator. Nobody reads or writes the
-- tables themselves.
grant execute on function private.terms_owed(uuid) to authenticated;
grant execute on function api.terms_asked() to authenticated, app_server;
grant execute on function api.legal_text(text) to authenticated, app_server;
grant execute on function api.accept_terms(uuid[]) to authenticated;
grant execute on function admin.consent_terms() to operator;
grant execute on function admin.publish_consent_term(text, text, text) to operator;
