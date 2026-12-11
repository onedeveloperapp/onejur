-- The operator's billing console (parity ID-056): only the role operator, which the server takes at aal2.
grant execute on function admin.billing_plans() to operator;
grant execute on function admin.save_plan(text, text, integer, integer, boolean, jsonb, integer) to operator;
grant execute on function admin.give_courtesy(uuid, text, timestamptz, text), admin.end_courtesy(uuid, text) to operator;
grant execute on function admin.billing_coupons(),
  admin.save_coupon(text, integer, integer, text[], integer, integer, timestamptz, boolean, text) to operator;
