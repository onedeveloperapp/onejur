-- A lawyer who leaves the firm, or stops being one of its lawyers, ends their custodies (private.custody_member_changed).
drop trigger if exists memberships_custody on core.memberships;
create trigger memberships_custody
  after delete or update of firm_function on core.memberships
  for each row execute function private.custody_member_changed();
