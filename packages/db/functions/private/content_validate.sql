-- A written piece goes to the lawyer (parity MK-041, MK-045): once its art is drawn, did not fit after OneJur's three
-- rounds, or failed; or with its texts only when the Artes do not draw it (sem_arte). From the queue or from the
-- drawing. Answers the piece's status.
create or replace function private.content_validate(p_piece uuid) returns text
language plpgsql volatile security definer set search_path = ''
as $$
declare
  p mkt.content_pieces;
begin
  select * into p from mkt.content_pieces x where x.id = p_piece for update;
  if not found then
    return null;
  end if;
  if p.status not in ('em_fila', 'produzindo') or p.written_at is null or p.work is not null then
    return p.status;
  end if;
  update mkt.content_pieces set status = 'em_validacao', art_state = coalesce(art_state, 'sem_arte'), updated_at = now()
  where id = p.id;
  perform private.content_attention(p.org_id);
  return 'em_validacao';
end
$$;
