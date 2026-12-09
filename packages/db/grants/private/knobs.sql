-- Every role that runs the platform's code reads the configuration.
grant execute on function private.knobs() to authenticated, operator, app_server, app_worker;
