-- Only the worker. Its net of the stored instants (worker.reconcile_instants) runs inside it.
grant execute on function worker.tick(text, text[], text, text, text[]) to app_worker;
-- The worker's own look at the platform, by ops.health_probe.
grant execute on function worker.health_check() to app_worker;
