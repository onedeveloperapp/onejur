-- A person in a room read it up to now (parity AT-055): what waited for them there is read. Returns whether they are in.
create or replace function api.room_read(p_room uuid) returns boolean
language plpgsql volatile security definer set search_path = ''
as $$
begin
  if auth.uid() is null or private.firm() is null or not private.aal_ok()
     or current_setting('app.visit', true) = 'on' then
    return false;
  end if;
  update msg.team_room_members m set read_until = now()
  where m.room_id = p_room and m.user_id = auth.uid() and m.org_id = private.firm();
  return found;
end
$$;
