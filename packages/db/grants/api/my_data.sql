-- The person's own data (parity ID-A13): whoever has an account, with a firm or without.
grant execute on function
  api.my_data(),
  api.my_data_request(),
  api.ask_my_deletion(text),
  api.withdraw_my_deletion()
to authenticated;
