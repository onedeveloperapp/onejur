-- A person asks a written piece's art now (parity MK-047, "Pedir a arte agora"), before the five days of its day; or
-- again, at the lawyer, when OneJur could not draw it ("Pedir a arte de novo"). The piece goes to its art and from it to
-- the lawyer. On the record. Answers the piece's status.
drop function if exists api.content_piece_validate_now(uuid);
create or replace function api.content_art_ask(p_piece uuid) returns text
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
  if p.written_at is null or p.work is not null
     or not (p.status = 'em_fila' or (p.status = 'em_validacao' and p.art_state = 'falhou')) then
    raise exception 'piece_not_ready' using errcode = '22023';
  end if;
  v_status := private.art_ask(p.id, auth.uid());
  perform private.record_audit('mkt.content_art_asked', firm, 'content_piece', p.id::text,
    jsonb_build_object('from', p.status, 'planned_on', p.planned_on));
  return v_status;
end
$$;
