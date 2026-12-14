-- The lawyer's cloud signature and the signed files (TB-074 to TB-076): the CPF and the authorization in course through
-- api; the signing by the worker, which opens the custody for the files it declares.
grant execute on function api.declare_lawyer_cpf(text), api.psc_pending_save(uuid, text, text, text),
  api.psc_pending_take(text), api.cloud_signature_ready(), api.package_sign(uuid) to authenticated;
grant execute on function worker.package_sign_target(uuid), worker.package_sign_reserve(uuid, bigint, text),
  worker.package_signed(uuid, jsonb, uuid, text), worker.reconcile_package_sign() to app_worker;
