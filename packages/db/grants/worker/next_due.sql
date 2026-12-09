-- Only the worker.
grant execute on function worker.next_due(text[]) to app_worker;
