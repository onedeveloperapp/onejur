-- Only the role operator, which the server takes at aal2 for an operator (src/infra/db.ts).
grant execute on function admin.firms(text, text, integer) to operator;
grant execute on function admin.firm_account(uuid) to operator;
grant execute on function admin.firm_modules(uuid) to operator;
grant execute on function admin.set_firm_module(uuid, text, boolean, text) to operator;
grant execute on function admin.set_test_firm(uuid, boolean, text) to operator;
grant execute on function admin.open_visit(uuid, text) to operator;
grant execute on function admin.end_visit() to operator;
-- The operator's acts on a person of a firm (parity OP-014, OP-015).
grant execute on function admin.reset_factors(uuid, text), admin.set_blocked(uuid, boolean, text) to operator;
