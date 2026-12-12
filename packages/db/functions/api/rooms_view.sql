-- The team's rooms as the reader sees them (parity AT-055), at aal2: the rooms they are in (and, for who manages them,
-- every room of the firm), each with who is in, whether it is archived, and how many messages wait for the reader; the
-- room chosen with its last hundred messages; and whether the reader manages rooms.
create or replace function api.rooms_view(p_room uuid) returns jsonb
language plpgsql stable security definer set search_path = ''
as $$
declare
  firm uuid := private.firm();
  v_manages boolean := private.rooms_manager();
  v_in boolean;
begin
  if auth.uid() is null or firm is null or not private.aal_ok() then
    return null;
  end if;
  v_in := p_room is not null and exists (select 1 from msg.team_room_members m join msg.team_rooms r on r.id = m.room_id
                                          where m.room_id = p_room and m.user_id = auth.uid() and r.org_id = firm);
  return jsonb_build_object(
    'manages', v_manages,
    'people', coalesce((select jsonb_agg(jsonb_build_object('id', m.user_id, 'name', coalesce(p.display_name, 'Pessoa'))
                                         order by p.display_name)
                        from core.memberships m join core.profiles p on p.id = m.user_id where m.org_id = firm), '[]'::jsonb),
    'rooms', coalesce((select jsonb_agg(jsonb_build_object(
                         'id', r.id, 'name', r.name, 'archived', r.archived_at is not null,
                         'archive_reason', r.archive_reason,
                         'in', exists (select 1 from msg.team_room_members m where m.room_id = r.id and m.user_id = auth.uid()),
                         'members', (select jsonb_agg(m.user_id) from msg.team_room_members m where m.room_id = r.id),
                         'waiting', (select count(*) from msg.team_room_messages x join msg.team_room_members m
                                       on m.room_id = x.room_id and m.user_id = auth.uid()
                                     where x.room_id = r.id and x.author is distinct from auth.uid()
                                       and x.created_at > coalesce(m.read_until, '-infinity'::timestamptz)),
                         'last_at', (select max(x.created_at) from msg.team_room_messages x where x.room_id = r.id))
                         order by r.archived_at nulls first, r.name)
                       from msg.team_rooms r
                       where r.org_id = firm
                         and (v_manages or exists (select 1 from msg.team_room_members m
                                                   where m.room_id = r.id and m.user_id = auth.uid()))), '[]'::jsonb),
    'room', case when v_in then (select jsonb_build_object(
               'id', r.id, 'name', r.name, 'archived', r.archived_at is not null,
               'messages', coalesce((select jsonb_agg(y.m order by y.at) from (
                   select x.created_at as at,
                          jsonb_build_object('id', x.id, 'body', x.body, 'at', x.created_at, 'mine', x.author = auth.uid(),
                                             'by', (select p.display_name from core.profiles p where p.id = x.author)) as m
                   from msg.team_room_messages x where x.room_id = r.id order by x.created_at desc limit 100) y), '[]'::jsonb))
             from msg.team_rooms r where r.id = p_room) end);
end
$$;
