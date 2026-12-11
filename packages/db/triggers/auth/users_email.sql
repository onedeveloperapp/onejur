-- A changed address of the login is on the record (private.on_email_changed; parity ID-039).
drop trigger if exists email_changed_from_users on auth.users;
create trigger email_changed_from_users
  after update of email on auth.users
  for each row when (old.email is distinct from new.email and old.email is not null)
  execute function private.on_email_changed();
