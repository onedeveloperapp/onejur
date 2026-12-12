-- A person in a room writes in it (parity AT-055), at aal2: only who is in, and never in an archived room; the people
-- of the room it cites are told on the bell; writing reads it up to now. Returns the message.
create or replace function api.room_post(p_room uuid, p_body text, p_mentions uuid[]) returns uuid
language plpgsql volatile security definer set search_path = ''
as $$
declare
  firm uuid := private.firm();
  r msg.team_rooms;
  v_body text := btrim(coalesce(p_body, ''));
  v_mentions uuid[];
  v_id uuid;
  v_user uuid;
begin
  if auth.uid() is null or firm is null or not private.aal_ok() then
    raise exception 'no_firm' using errcode = '42501';
  end if;
  if current_setting('app.visit', true) = 'on' then
    raise exception 'not_in_visit' using errcode = '42501';
  end if;
  select * into r from msg.team_rooms x where x.id = p_room and x.org_id = firm;
  if not found or not exists (select 1 from msg.team_room_members m where m.room_id = r.id and m.user_id = auth.uid()) then
    raise exception 'room_not_found' using errcode = 'P0002';
  end if;
  if r.archived_at is not null then
    raise exception 'room_archived' using errcode = '22023';
  end if;
  if char_length(v_body) not between 1 and 4000 then
    raise exception 'message_invalid' using errcode = '22023';
  end if;
  select coalesce(array_agg(distinct m.user_id), '{}') into v_mentions
  from msg.team_room_members m where m.room_id = r.id and m.user_id = any (coalesce(p_mentions, '{}'))
    and m.user_id <> auth.uid();
  insert into msg.team_room_messages (room_id, org_id, author, body, mentions)
  values (r.id, firm, auth.uid(), v_body, v_mentions)
  returning id into v_id;
  update msg.team_room_members set read_until = now() where room_id = r.id and user_id = auth.uid();
  foreach v_user in array v_mentions loop
    perform private.notify(v_user, firm, 'salas', 'atendimento.bell_room', 'room:' || v_id::text || ':' || v_user::text,
      jsonb_build_object('name', (select p.display_name from core.profiles p where p.id = auth.uid()), 'room', r.name),
      '/atendimento/salas?sala=' || r.id::text);
  end loop;
  return v_id;
end
$$;
