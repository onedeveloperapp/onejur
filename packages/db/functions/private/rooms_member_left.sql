-- Whoever leaves the firm leaves its rooms (parity AT-055).
create or replace function private.rooms_member_left() returns trigger
language plpgsql volatile security definer set search_path = ''
as $$
begin
  delete from msg.team_room_members m where m.org_id = old.org_id and m.user_id = old.user_id;
  return old;
end
$$;
