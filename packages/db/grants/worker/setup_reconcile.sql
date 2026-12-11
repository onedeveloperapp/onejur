-- The nightly check of the setups is the worker's alone.
grant execute on function worker.setup_reconcile() to app_worker;
