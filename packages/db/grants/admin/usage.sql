-- The platform's usage events for the operator (parity OP-035); the daily fold is the worker's alone.
grant execute on function admin.usage_daily(integer) to operator;
grant execute on function worker.usage_rollup() to app_worker;
