-- Only the worker. Its net of the stored instants (worker.reconcile_instants) runs inside it.
grant execute on function worker.tick(text, text[], text, text, text[]) to app_worker;
