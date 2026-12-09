-- The hourly net runs in the transaction that ends an ops.reconcile job; each kind's set query is called by it.
grant execute on function worker.reconcile(text) to app_worker;
