-- Whoever leaves the firm leaves its rooms (private.rooms_member_left).
drop trigger if exists memberships_rooms on core.memberships;
create trigger memberships_rooms
  after delete on core.memberships
  for each row execute function private.rooms_member_left();
