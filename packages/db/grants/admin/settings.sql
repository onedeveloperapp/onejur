-- The platform's configuration in the operator's console (parity OP-025).
grant execute on function admin.settings(), admin.set_setting(text, jsonb) to operator;
