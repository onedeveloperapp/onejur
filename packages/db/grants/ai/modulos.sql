-- The versions of a module (parity IA-025 to IA-031): the operator reads and writes them at aal2 through admin alone;
-- ref.module_versions is read by no role directly, and the worker reads a module's version through ai_reserve.
grant execute on function
  admin.module_versions(),
  admin.draft_module_version(text, text),
  admin.publish_module_version(uuid),
  admin.withdraw_module_version(uuid, text),
  admin.discard_module_version(uuid)
to operator;
