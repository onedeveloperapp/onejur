-- A person who leaves the firm takes their photo with them (private.member_photo_gone).
drop trigger if exists memberships_photo on core.memberships;
create trigger memberships_photo
  after delete on core.memberships
  for each row execute function private.member_photo_gone();
