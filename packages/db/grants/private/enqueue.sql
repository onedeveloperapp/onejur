-- Commands, webhooks and the worker enqueue in the transaction of their act.
grant execute on function private.enqueue(text, text, uuid, jsonb, timestamptz) to authenticated, operator, app_server, app_worker;
