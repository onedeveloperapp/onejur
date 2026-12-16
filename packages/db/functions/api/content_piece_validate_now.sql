-- A person takes a written piece to the lawyer now, before the five days of its day (parity MK-047). On the record.
-- Answers the piece's status.
create or replace function api.content_piece_validate_now(p_piece uuid) returns text
language plpgsql volatile security definer set search_path = ''
as $$
declare
  firm uuid := private.content_actor();
  p mkt.content_pieces;
  v_status text;
begin
  select * into p from mkt.content_pieces x where x.id = p_piece and x.org_id = firm for update;
  if not found then
    raise exception 'piece_not_found' using errcode = 'P0002';
  end if;
  if p.status <> 'em_fila' or p.written_at is null or p.work is not null then
    raise exception 'piece_not_ready' using errcode = '22023';
  end if;
  v_status := private.content_validate(p.id);
  perform private.record_audit('mkt.content_validated_now', firm, 'content_piece', p.id::text,
    jsonb_build_object('planned_on', p.planned_on));
  return v_status;
end
$$;
