-- Only the worker.
grant execute on function worker.fail(bigint, text, text, boolean) to app_worker;
