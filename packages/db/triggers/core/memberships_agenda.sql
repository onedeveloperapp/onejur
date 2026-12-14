-- Whoever leaves the firm ends their calendar link (private.agenda_member_left).
drop trigger if exists memberships_agenda on core.memberships;
create trigger memberships_agenda
  after delete on core.memberships
  for each row execute function private.agenda_member_left();
