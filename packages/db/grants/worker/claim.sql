-- Only the worker.
grant execute on function worker.claim(text, text[], text[], int) to app_worker;
