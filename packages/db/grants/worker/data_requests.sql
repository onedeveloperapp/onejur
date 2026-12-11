-- The reminder of a request and the e-mail that answers it.
grant execute on function worker.data_request_due(uuid), worker.data_request_email(uuid) to app_worker;
