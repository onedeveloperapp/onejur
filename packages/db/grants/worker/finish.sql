-- Only the worker.
grant execute on function worker.finish(bigint, text) to app_worker;
