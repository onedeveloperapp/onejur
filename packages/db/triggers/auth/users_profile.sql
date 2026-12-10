-- A new account gets its profile (private.on_new_user; parity ID-001).
drop trigger if exists profiles_from_users on auth.users;
create trigger profiles_from_users
  after insert on auth.users
  for each row execute function private.on_new_user();
