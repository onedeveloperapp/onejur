-- A written piece goes to the lawyer (parity MK-041, MK-045): five days before its day, or now when a person asks.
-- Until the Artes come, with its texts only (art_state sem_arte); with them, it will go to its art first. Answers the
-- piece's status.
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
  if p.status <> 'em_fila' or p.written_at is null or p.work is not null then
    return p.status;
  end if;
  update mkt.content_pieces set status = 'em_validacao', art_state = 'sem_arte', updated_at = now()
  where id = p.id;
  perform private.content_attention(p.org_id);
  return 'em_validacao';
end
$$;
