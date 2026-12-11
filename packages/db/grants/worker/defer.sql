-- Only the worker.
grant execute on function worker.defer(bigint, text, timestamptz, text) to app_worker;
