-- Who manages the firm or a sócio archives a room with why, or brings it back (parity AT-055): an archived room keeps
-- its messages and takes no new ones. Returns whether it is archived now.
create or replace function api.room_archive(p_room uuid, p_archive boolean, p_reason text) returns boolean
language plpgsql volatile security definer set search_path = ''
as $$
declare
  firm uuid := private.firm();
  v_reason text := nullif(btrim(coalesce(p_reason, '')), '');
begin
  if not private.rooms_manager() then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  if not exists (select 1 from msg.team_rooms r where r.id = p_room and r.org_id = firm) then
    raise exception 'room_not_found' using errcode = 'P0002';
  end if;
  if p_archive then
    if v_reason is null or char_length(v_reason) not between 3 and 300 then
      raise exception 'reason_required' using errcode = '22023';
    end if;
    update msg.team_rooms set archived_at = coalesce(archived_at, now()), archive_reason = v_reason, updated_at = now()
    where id = p_room;
  else
    update msg.team_rooms set archived_at = null, archive_reason = null, updated_at = now() where id = p_room;
  end if;
  perform private.record_audit('msg.room_archived', firm, 'team_room', p_room::text,
    jsonb_build_object('archived', p_archive));
  return p_archive;
end
$$;
