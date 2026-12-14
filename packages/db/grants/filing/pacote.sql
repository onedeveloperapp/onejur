-- The filing package and the receipt (TB-072 to TB-079): asked and the receipt kept through api; built and read by the
-- rule by the worker. No table of filing is read directly.
grant execute on function api.package_request(uuid), api.filing_receipt(uuid, text, date, uuid, boolean) to authenticated;
grant execute on function worker.package_build_target(uuid), worker.package_reserve(uuid, bigint, text),
  worker.package_built(uuid, jsonb, jsonb, text, text), worker.package_facts(uuid),
  worker.package_holds_saved(uuid, text[], text), worker.reconcile_package(), worker.reconcile_package_check()
  to app_worker;
grant execute on function api.package_files(uuid) to authenticated;
