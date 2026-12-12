-- Who manages the firm or a sócio creates a room of the team, or renames it and chooses who is in (parity AT-055), at
-- aal2: only people of the firm are in, and whoever saves it is always in. Returns the room.
create or replace function api.room_save(p_room uuid, p_name text, p_members uuid[]) returns uuid
language plpgsql volatile security definer set search_path = ''
as $$
declare
  firm uuid := private.firm();
  v_name text := btrim(regexp_replace(coalesce(p_name, ''), '\s+', ' ', 'g'));
  v_id uuid;
begin
  if not private.rooms_manager() then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  if char_length(v_name) not between 2 and 60 then
    raise exception 'room_name_invalid' using errcode = '22023';
  end if;
  if p_room is null then
    insert into msg.team_rooms (org_id, name, created_by) values (firm, v_name, auth.uid()) returning id into v_id;
  else
    update msg.team_rooms set name = v_name, updated_at = now() where id = p_room and org_id = firm
    returning id into v_id;
    if v_id is null then
      raise exception 'room_not_found' using errcode = 'P0002';
    end if;
  end if;
  delete from msg.team_room_members m where m.room_id = v_id
    and m.user_id <> all (coalesce(p_members, '{}') || auth.uid());
  insert into msg.team_room_members (room_id, org_id, user_id)
  select v_id, firm, x.user_id from core.memberships x
  where x.org_id = firm and x.user_id = any (coalesce(p_members, '{}') || auth.uid())
  on conflict (room_id, user_id) do nothing;
  perform private.record_audit('msg.room_saved', firm, 'team_room', v_id::text, jsonb_build_object('new', p_room is null));
  return v_id;
end
$$;
