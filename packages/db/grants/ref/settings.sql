-- Read through private.knobs(); written by migrations and the operator's functions.
grant select on ref.settings to authenticated, operator, app_server, app_worker;
