-- Only the role operator, which the server takes at aal2 for an operator (src/infra/db.ts).
grant execute on function admin.firms(text, text, integer) to operator;
grant execute on function admin.firm_account(uuid) to operator;
grant execute on function admin.firm_modules(uuid) to operator;
grant execute on function admin.set_firm_module(uuid, text, boolean, text) to operator;
grant execute on function admin.set_test_firm(uuid, boolean, text) to operator;
-- The firm's simulators, on or off (the user, 2026-12-16).
grant execute on function admin.set_firm_stand_ins(uuid, boolean, text) to operator;
grant execute on function admin.open_visit(uuid, text) to operator;
grant execute on function admin.end_visit() to operator;
-- The operator's acts on a person of a firm (parity OP-014, OP-015).
grant execute on function admin.reset_factors(uuid, text), admin.set_blocked(uuid, boolean, text) to operator;
-- The accounts with no firm and the operator role (parity OP-006, OP-001).
grant execute on function admin.accounts(text, text, integer), admin.set_operator(uuid, boolean, text) to operator;
-- The overview of the platform's numbers (parity OP-004).
grant execute on function admin.platform_numbers() to operator;
-- The deletion of an account (parity OP-016).
grant execute on function admin.account_deletion(uuid), admin.delete_account(uuid, text, text, uuid) to operator;
-- The parts of the dossier read on their own (parity OP-008, OP-009), and the suspension of a subscription (OP-032).
grant execute on function admin.firm_money(uuid), admin.firm_access(uuid), admin.firm_operation(uuid) to operator;
grant execute on function admin.suspend_subscription(uuid, boolean, text) to operator;
-- The platform's health at the top of the console (F9).
grant execute on function admin.platform_health() to operator;
