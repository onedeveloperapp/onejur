grant execute on function api.package_sheet(uuid) to authenticated;
-- A package ready for days (parity TB-082): reminded by the worker.
grant execute on function worker.package_wait_remind(uuid), worker.reconcile_wait_reminder() to app_worker;
