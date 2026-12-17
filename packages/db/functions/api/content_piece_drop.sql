-- A person takes a piece out of the board (parity MK-047): an idea, or a piece not yet published. Whatever OneJur owed
-- on it stops and an approval goes; its day is free, and OneJur plans it again. On the record with where it was.
create or replace function api.content_piece_drop(p_piece uuid) returns void
language plpgsql volatile security definer set search_path = ''
as $$
declare
  firm uuid := private.content_actor();
  p mkt.content_pieces;
begin
  select * into p from mkt.content_pieces x where x.id = p_piece and x.org_id = firm for update;
  if not found then
    raise exception 'piece_not_found' using errcode = 'P0002';
  end if;
  if p.status in ('publicado', 'fora') then
    raise exception 'piece_not_open' using errcode = '22023';
  end if;
  update mkt.content_pieces
  set status = 'fora', removed_from = p.status, removed_by = auth.uid(), removed_at = now(), work = null,
      work_at = null, work_failed_at = null, approved_by = null, approved_at = null, approved_hash = null,
      approved_art_version = null, updated_at = now()
  where id = p.id;
  perform private.art_drop_asked(p.id);
  perform private.record_audit('mkt.content_piece_dropped', firm, 'content_piece', p.id::text,
    jsonb_build_object('from', p.status));
  perform private.content_attention(firm);
  if p.planned_on is not null then
    perform private.content_plan_soon(firm);
  end if;
end
$$;
