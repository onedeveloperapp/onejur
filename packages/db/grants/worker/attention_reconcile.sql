-- The hourly check of the attention runs in the transaction that ends an ops.attention_reconcile job.
grant execute on function worker.attention_reconcile(text) to app_worker;
