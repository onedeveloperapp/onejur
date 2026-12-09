-- Only the worker.
grant execute on function worker.tick(text, text[], text, text, text[]) to app_worker;
