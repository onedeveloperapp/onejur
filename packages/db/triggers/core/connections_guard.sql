-- The details of a connection never hold a credential's name (private.connections_guard).
drop trigger if exists connections_guard on core.connections;
create trigger connections_guard
  before insert or update on core.connections
  for each row execute function private.connections_guard();
